import LeanTodo.Json

open Lean
namespace LeanTodo

structure TodoRow where
  id : Nat
  title : String
  done : Nat

class FromRow (α β : Type) where
  fromRow : α → Except String β

open FromRow

instance : FromRow TodoRow Todo where
  fromRow r := match r.done with
    | 0 => .ok ⟨r.id, r.title, false⟩
    | 1 => .ok ⟨r.id, r.title, true⟩
    | _ => .error "invalid SQLite boolean"

def Todo.toRow (t : Todo) : TodoRow := ⟨t.id, t.title, if t.done then 1 else 0⟩

theorem Todo.row_roundtrip (t : Todo) : fromRow t.toRow = .ok t := by
  obtain ⟨id, title, done⟩ := t
  cases done <;> rfl

def rowDecoder : Schema.Decoder Todo :=
  let row := Schema.todoFields TodoRow.mk Schema.identifier
  ⟨row.schema, fun j => row.read j >>= fromRow⟩

def restore (j : Json) : Except String TodoList := do
  let state ← (Schema.state rowDecoder).read j
  return (← verified state).val

-- Keep nextId independently of the rows, including after clearing the last item.
def ddl : String :=
  let spaces := String.intercalate "," (titleSpaces.map toString)
  s!"CREATE TABLE IF NOT EXISTS todo_state (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  nextId INTEGER NOT NULL CHECK (nextId BETWEEN 0 AND {maxId})
) STRICT;
INSERT OR IGNORE INTO todo_state SELECT 1, 0 WHERE NOT EXISTS (SELECT 1 FROM todo_state);
CREATE TABLE IF NOT EXISTS todos (
  id INTEGER NOT NULL PRIMARY KEY CHECK (id BETWEEN 0 AND {maxId}),
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND {maxTitle}
    AND instr(title, char(0)) = 0 AND title = trim(title, char({spaces}))),
  done INTEGER NOT NULL CHECK (done IN (0, 1)),
  position INTEGER NOT NULL UNIQUE CHECK (position BETWEEN 0 AND {maxTodos - 1})
) STRICT, WITHOUT ROWID;
CREATE TRIGGER IF NOT EXISTS todos_insert BEFORE INSERT ON todos
WHEN NEW.id >= (SELECT nextId FROM todo_state)
BEGIN SELECT RAISE(ABORT, 'id out of range'); END;
CREATE TRIGGER IF NOT EXISTS todos_update BEFORE UPDATE OF id ON todos
WHEN NEW.id >= (SELECT nextId FROM todo_state)
BEGIN SELECT RAISE(ABORT, 'id out of range'); END;
CREATE TRIGGER IF NOT EXISTS state_delete BEFORE DELETE ON todo_state
BEGIN SELECT RAISE(ABORT, 'nextId is required'); END;
CREATE TRIGGER IF NOT EXISTS state_insert BEFORE INSERT ON todo_state
WHEN NEW.nextId < (SELECT nextId FROM todo_state)
BEGIN SELECT RAISE(ABORT, 'nextId cannot decrease'); END;
CREATE TRIGGER IF NOT EXISTS state_update BEFORE UPDATE OF nextId ON todo_state
WHEN NEW.nextId < OLD.nextId
BEGIN SELECT RAISE(ABORT, 'nextId cannot decrease'); END;"

end LeanTodo
