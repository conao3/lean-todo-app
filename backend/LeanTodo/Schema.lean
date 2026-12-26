import Lean.Data.Json
import LeanTodo.Basic

open Lean
namespace LeanTodo

def maxId : Nat := 9007199254740991
def maxTodos : Nat := 1000
def maxTitle : Nat := 200

-- Unicode White_Space and the byte-order mark.
def titleSpaces : List Nat :=
  [9, 10, 11, 12, 13, 32, 133, 160, 5760] ++ List.range' 8192 11 ++
  [8232, 8233, 8239, 8287, 12288, 65279]

def normalizeTitle (s : String) : String :=
  let space := fun (c : Char) => titleSpaces.contains c.toNat
  String.ofList ((s.toList.dropWhile space).reverse.dropWhile space).reverse

structure Request where
  state : TodoList
  command : Command

inductive Response where
  | success (state : TodoList)
  | failure (error : String)

deriving instance ToJson for Todo
deriving instance ToJson for TodoList

namespace Schema

structure Decoder (α : Type) where
  schema : Json
  read : Json → Except String α

structure Fields (α : Type) where
  props : List (String × Json)
  read : Json → Except String α

def record (ctor : α) : Fields α := ⟨[], fun _ => pure ctor⟩

def Fields.field (fs : Fields (α → β)) (name : String) (d : Decoder α) : Fields β :=
  ⟨fs.props ++ [(name, d.schema)], fun j => do
    let f ← fs.read j
    return f (← d.read (← j.getObjVal? name))⟩

def Fields.finish (fs : Fields α) : Decoder α :=
  ⟨Json.mkObj [("type", .str "object"), ("properties", Json.mkObj fs.props),
    ("required", toJson (fs.props.map Prod.fst)), ("additionalProperties", .bool false)],
   fun j => do
    if (← j.getObj?).size != fs.props.length then throw "unexpected or missing fields"
    fs.read j⟩

def ref (name : String) (d : Decoder α) : Decoder α :=
  { d with schema := Json.mkObj [("$ref", .str ("#/$defs/" ++ name))] }

def literal (v : Json) : Decoder Unit :=
  ⟨Json.mkObj [("const", v)], fun j => do
    if j != v then throw "unexpected tag"⟩

def choice (ds : List (Decoder α)) : Decoder α :=
  ⟨Json.mkObj [("oneOf", toJson (ds.map Decoder.schema))], fun j => do
    for d in ds do
      if let .ok a := d.read j then return a
    throw "invalid variant or fields"⟩

-- JSON Schema integers include decimal spellings such as 1.0. Avoid rounding
-- through Float or allocating a power of ten for a large negative exponent.
private def exactNat (n : Nat) : Nat → Except String Nat
  | 0 => pure n
  | e + 1 =>
    if n == 0 then pure 0
    else if n % 10 == 0 then exactNat (n / 10) e
    else throw "expected an integer"

def identifier : Decoder Nat :=
  ⟨Json.mkObj [("type", .str "integer"), ("minimum", toJson 0), ("maximum", toJson maxId)],
   fun j => do
    let number ← j.getNum?
    if number.mantissa < 0 then throw "negative id"
    let n ← exactNat number.mantissa.toNat number.exponent
    if n > maxId then throw "unsafe id"
    return n⟩

def boolean : Decoder Bool := ⟨Json.mkObj [("type", .str "boolean")], Json.getBool?⟩
def text : Decoder String := ⟨Json.mkObj [("type", .str "string")], Json.getStr?⟩

def checkedTitle (trim : Bool) (raw : String) :
    Except String { s : String // s = normalizeTitle raw ∧ (trim = false → raw = s) ∧
      0 < s.length ∧ s.length ≤ maxTitle ∧ s.contains '\x00' = false } :=
  let s := normalizeTitle raw
  if h : (trim = false → raw = s) ∧ 0 < s.length ∧ s.length ≤ maxTitle ∧
      s.contains '\x00' = false then
    .ok ⟨s, rfl, h⟩
  else .error "invalid todo title"

def title (trim : Bool) : Decoder String :=
  let spaces := String.ofList (titleSpaces.map Char.ofNat)
  let edge := "[^" ++ spaces ++ "\\u0000]"
  let pad := if trim then "[" ++ spaces ++ "]*" else ""
  let pattern := "^" ++ pad ++ edge ++ "(?:[^\\u0000]{0," ++ toString (maxTitle - 2) ++
    "}" ++ edge ++ ")?" ++ pad ++ "$"
  let bounds := if trim then [] else [("maxLength", toJson maxTitle)]
  ⟨Json.mkObj ([("type", .str "string"), ("minLength", toJson 1), ("pattern", .str pattern)] ++ bounds),
   fun j => do
    return (← checkedTitle trim (← j.getStr?)).val⟩

def todoFields (ctor : Nat → String → α → β) (done : Decoder α) :=
  record ctor
    |>.field "id" (ref "Id" identifier)
    |>.field "title" (ref "Title" (title false))
    |>.field "done" done
    |>.finish

def todo := todoFields Todo.mk boolean

def items (d : Decoder Todo) : Decoder (List Todo) :=
  ⟨Json.mkObj [("type", .str "array"), ("items", d.schema), ("maxItems", toJson maxTodos)],
   fun j => do
    let xs ← j.getArr?
    if xs.size > maxTodos then throw "too many todos"
    xs.toList.mapM d.read⟩

def state (d : Decoder Todo) :=
  ((record TodoList.mk).field "items" (items d)).field "nextId" (ref "Id" identifier) |>.finish

def todoList := state (ref "Todo" todo)

def variant (tag : String) (ctor : α) : Fields α :=
  (record (fun (_ : Unit) => ctor)).field "type" (literal (.str tag))

def command : Decoder Command := choice [
  ((variant "add" Command.add).field "title" (title true)).finish,
  ((variant "toggle" Command.toggle).field "id" (ref "Id" identifier)).finish,
  ((variant "remove" Command.remove).field "id" (ref "Id" identifier)).finish,
  (variant "clearCompleted" Command.clearCompleted).finish]

def request := ((record Request.mk).field "state" (ref "TodoList" todoList)).field
  "command" (ref "Command" command) |>.finish

def response : Decoder Response := choice [
  (((record (fun (_ : Unit) => Response.success)).field "ok" (literal (.bool true))).field
    "state" (ref "TodoList" todoList)).finish,
  (((record (fun (_ : Unit) => Response.failure)).field "ok" (literal (.bool false))).field
    "error" text).finish]

def document := Json.mkObj [
  ("$schema", .str "https://json-schema.org/draft/2020-12/schema"),
  ("$defs", Json.mkObj [("Id", identifier.schema), ("Title", (title false).schema),
    ("Todo", todo.schema), ("TodoList", todoList.schema), ("Command", command.schema),
    ("Request", request.schema), ("Response", response.schema)]),
  ("oneOf", toJson [(ref "Request" request).schema, (ref "Response" response).schema])]

end Schema
end LeanTodo
