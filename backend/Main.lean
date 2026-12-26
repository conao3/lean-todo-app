import LeanTodo

open Lean LeanTodo

def run (args : List String) (input : String) : Except String TodoList := do
  let j ← Json.parse input
  match args with
  | [] => applyRequest (← fromJson? j)
  | ["--restore"] => restore j
  | _ => throw "unknown option"

def main (args : List String) : IO Unit := do
  if args == ["--contract"] then
    IO.println (Json.mkObj [("schema", Schema.document), ("ddl", .str ddl),
      ("spaces", toJson titleSpaces)]).compress
    return
  let input ← (← IO.getStdin).readToEnd
  let response := match run args input with
    | .ok state => Response.success state
    | .error msg => Response.failure msg
  IO.println (toJson response).compress
