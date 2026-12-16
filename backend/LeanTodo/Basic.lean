namespace LeanTodo

structure Todo where
  id : Nat
  title : String
  done : Bool
deriving Repr, DecidableEq, Inhabited

structure TodoList where
  items : List Todo
  nextId : Nat
deriving Repr, Inhabited

inductive Command where
  | add (title : String)
  | toggle (id : Nat)
  | remove (id : Nat)
  | clearCompleted
deriving Repr

namespace TodoList

def ids (l : TodoList) : List Nat := l.items.map (·.id)

structure Valid (l : TodoList) : Prop where
  ids_lt : ∀ t ∈ l.items, t.id < l.nextId
  nodup : l.ids.Nodup

def empty : TodoList := { items := [], nextId := 0 }

theorem empty_valid : empty.Valid := by
  refine ⟨?_, ?_⟩
  · intro t ht; simp [empty] at ht
  · simp [empty, ids]

def add (l : TodoList) (title : String) : TodoList :=
  { items := { id := l.nextId, title := title, done := false } :: l.items
    nextId := l.nextId + 1 }

def toggle (l : TodoList) (tid : Nat) : TodoList :=
  { l with items := l.items.map fun t => if t.id == tid then { t with done := !t.done } else t }

def remove (l : TodoList) (tid : Nat) : TodoList :=
  { l with items := l.items.filter fun t => t.id != tid }

def clearCompleted (l : TodoList) : TodoList :=
  { l with items := l.items.filter fun t => !t.done }

theorem add_valid (l : TodoList) (title : String) (h : l.Valid) : (l.add title).Valid := by
  refine ⟨?_, ?_⟩
  · intro t ht
    simp only [add, List.mem_cons] at ht
    rcases ht with rfl | ht
    · exact Nat.lt_succ_self _
    · exact Nat.lt_succ_of_lt (h.ids_lt t ht)
  · simp only [add, ids, List.map_cons, List.nodup_cons]
    refine ⟨?_, h.nodup⟩
    intro hmem
    simp only [List.mem_map] at hmem
    obtain ⟨t, ht, hid⟩ := hmem
    have := h.ids_lt t ht
    omega

theorem toggle_valid (l : TodoList) (tid : Nat) (h : l.Valid) : (l.toggle tid).Valid := by
  have key : ∀ s : Todo,
      ((if s.id == tid then { s with done := !s.done } else s) : Todo).id = s.id := by
    intro s; split <;> rfl
  refine ⟨?_, ?_⟩
  · intro t ht
    simp only [toggle, List.mem_map] at ht
    obtain ⟨s, hs, rfl⟩ := ht
    rw [key s]
    exact h.ids_lt s hs
  · have heq : (l.toggle tid).ids = l.ids := by
      simp only [toggle, ids, List.map_map]
      apply List.map_congr_left
      intro s _
      exact key s
    rw [heq]
    exact h.nodup

private theorem filter_valid (l : TodoList) (keep : Todo → Bool) (h : l.Valid) :
    ({ l with items := l.items.filter keep } : TodoList).Valid := by
  refine ⟨?_, ?_⟩
  · intro t ht
    exact h.ids_lt t (List.mem_filter.mp ht).1
  · have hsub : (l.items.filter keep).Sublist l.items := List.filter_sublist
    exact (hsub.map Todo.id).nodup h.nodup

theorem remove_valid (l : TodoList) (tid : Nat) (h : l.Valid) : (l.remove tid).Valid :=
  filter_valid l _ h

theorem clearCompleted_valid (l : TodoList) (h : l.Valid) : l.clearCompleted.Valid :=
  filter_valid l _ h

theorem clearCompleted_mem (l : TodoList) (t : Todo) :
    t ∈ l.clearCompleted.items ↔ t ∈ l.items ∧ t.done = false := by
  simp [clearCompleted]

theorem clearCompleted_sublist (l : TodoList) : l.clearCompleted.items.Sublist l.items :=
  List.filter_sublist

theorem clearCompleted_nextId (l : TodoList) : l.clearCompleted.nextId = l.nextId := rfl

theorem clearCompleted_idempotent (l : TodoList) : l.clearCompleted.clearCompleted = l.clearCompleted := by
  obtain ⟨items, nextId⟩ := l
  simp only [clearCompleted, List.filter_filter, Bool.and_self]

theorem add_length (l : TodoList) (title : String) :
    (l.add title).items.length = l.items.length + 1 := by
  simp [add]

theorem toggle_length (l : TodoList) (tid : Nat) :
    (l.toggle tid).items.length = l.items.length := by
  simp [toggle]

theorem remove_removes (l : TodoList) (tid : Nat) : tid ∉ (l.remove tid).ids := by
  intro hmem
  simp only [remove, ids, List.mem_map] at hmem
  obtain ⟨t, ht, hid⟩ := hmem
  simp only [List.mem_filter] at ht
  rw [hid] at ht
  simp at ht

theorem toggle_involutive (l : TodoList) (tid : Nat) : (l.toggle tid).toggle tid = l := by
  obtain ⟨items, nextId⟩ := l
  simp only [toggle]
  congr 1
  induction items with
  | nil => rfl
  | cons a as ih =>
    simp only [List.map_cons]
    rw [ih]
    congr 1
    cases h : a.id == tid with
    | true => simp [h, Bool.not_not]
    | false => simp [h]

theorem remove_idempotent (l : TodoList) (tid : Nat) :
    (l.remove tid).remove tid = l.remove tid := by
  obtain ⟨items, nextId⟩ := l
  simp only [remove, List.filter_filter, Bool.and_self]

def step (l : TodoList) : Command → TodoList
  | .add title => l.add title
  | .toggle tid => l.toggle tid
  | .remove tid => l.remove tid
  | .clearCompleted => l.clearCompleted

theorem step_valid (l : TodoList) (c : Command) (h : l.Valid) : (l.step c).Valid := by
  cases c with
  | add title => exact add_valid l title h
  | toggle tid => exact toggle_valid l tid h
  | remove tid => exact remove_valid l tid h
  | clearCompleted => exact clearCompleted_valid l h

instance (l : TodoList) : Decidable l.Valid :=
  decidable_of_iff
    ((∀ t ∈ l.items, t.id < l.nextId) ∧ l.ids.Nodup)
    ⟨fun h => ⟨h.1, h.2⟩, fun h => ⟨h.ids_lt, h.nodup⟩⟩

end TodoList

def VTodoList := { l : TodoList // l.Valid }

namespace VTodoList

def empty : VTodoList := ⟨TodoList.empty, TodoList.empty_valid⟩

def step (l : VTodoList) (c : Command) : VTodoList :=
  ⟨l.val.step c, TodoList.step_valid l.val c l.property⟩

def ofTodoList? (l : TodoList) : Option VTodoList :=
  if h : l.Valid then some ⟨l, h⟩ else none

end VTodoList
end LeanTodo
