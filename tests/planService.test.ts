// Unit tests for the plan editing helpers.
import { describe, expect, it } from '@jest/globals';
import { addTask, createEmptyPlan, moveTask, removeTask, totalPlanMinutes, updateTask } from '../src/services/planService';

describe('planService', () => {
  it('adds tasks in order and totals their duration', () => {
    let plan = createEmptyPlan(80, false);
    plan = addTask(plan, 'navigation');
    plan = addTask(plan, 'music');
    expect(plan.tasks.map((t) => t.activityId)).toEqual(['navigation', 'music']);
    expect(totalPlanMinutes(plan)).toBe(60);
  });

  it('updates, moves and removes a task without mutating the original plan', () => {
    const original = addTask(addTask(createEmptyPlan(80, false), 'camera'), 'gaming');
    const [first, second] = original.tasks;

    const updated = updateTask(original, first.id, { durationMinutes: 45 });
    expect(updated.tasks[0].durationMinutes).toBe(45);
    expect(original.tasks[0].durationMinutes).toBe(30); // original untouched

    const moved = moveTask(updated, second.id, -1);
    expect(moved.tasks[0].id).toBe(second.id);
    expect(moveTask(moved, second.id, -1)).toBe(moved); // can't move above the top

    const removed = removeTask(moved, first.id);
    expect(removed.tasks).toHaveLength(1);
  });
});