import LeanTodo.Schema

open Lean
namespace LeanTodo

instance : FromJson Todo := ⟨Schema.todo.read⟩
instance : FromJson TodoList := ⟨Schema.todoList.read⟩
instance : FromJson Command := ⟨Schema.command.read⟩
instance : FromJson Request := ⟨Schema.request.read⟩
instance : FromJson Response := ⟨Schema.response.read⟩

instance : ToJson Response where
  toJson
    | .success state => Json.mkObj [("ok", .bool true), ("state", toJson state)]
    | .failure error => Json.mkObj [("ok", .bool false), ("error", .str error)]

def verified (state : TodoList) : Except String VTodoList :=
  match VTodoList.ofTodoList? state with
  | none => .error "invalid state: violates the verified invariant"
  | some vl => .ok vl

def applyRequest (req : Request) : Except String TodoList := do
  let vl ← verified req.state
  if let .add _ := req.command then
    if req.state.items.length ≥ maxTodos || req.state.nextId ≥ maxId then
      throw "the list cannot accept more items"
  return (vl.step req.command).val

end LeanTodo
