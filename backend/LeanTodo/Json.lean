import Lean.Data.Json
import LeanTodo.Basic

open Lean

namespace LeanTodo

deriving instance FromJson, ToJson for Todo
deriving instance FromJson, ToJson for TodoList

-- Unicode White_Space plus the byte-order mark, shared with the web input parser.
private def isTitleSpace (c : Char) : Bool :=
  let n := c.toNat
  (9 ≤ n && n ≤ 13) || n == 0x20 || n == 0x85 || n == 0xA0 || n == 0x1680 ||
    (0x2000 ≤ n && n ≤ 0x200A) || n == 0x2028 || n == 0x2029 || n == 0x202F ||
    n == 0x205F || n == 0x3000 || n == 0xFEFF

private def parseTitle (title : String) : Except String String := do
  let chars := ((title.toList.dropWhile isTitleSpace).reverse.dropWhile isTitleSpace).reverse
  if chars.isEmpty then
    throw "todo title cannot be blank"
  if chars.length > 200 then
    throw "todo title cannot exceed 200 characters"
  return String.ofList chars

instance : FromJson Command where
  fromJson? j := do
    let type ← (← j.getObjVal? "type").getStr?
    match type with
    | "add" => return .add (← parseTitle (← (← j.getObjVal? "title").getStr?))
    | "toggle" => return .toggle (← (← j.getObjVal? "id").getNat?)
    | "remove" => return .remove (← (← j.getObjVal? "id").getNat?)
    | "clearCompleted" => return .clearCompleted
    | other => throw s!"unknown command type: {other}"

structure Request where
  state : TodoList
  command : Command

instance : FromJson Request where
  fromJson? j := do
    let state : TodoList ← fromJson? (← j.getObjVal? "state")
    let command : Command ← fromJson? (← j.getObjVal? "command")
    return { state, command }

end LeanTodo
