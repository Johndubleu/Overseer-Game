import { describe, expect, it } from 'vitest';
import { createInitialState, migrateSave } from '../state/gameState';
import { selectHighestPriorityRole } from './simulation';

describe('save migration', () => {
  it('backfills legacy colonizers with a priority matrix', () => {
    const migrated = migrateSave({
      version: 2,
      colonizers: [{ id: 'legacy', name: 'Legacy', job: 'miner', priority: 3 }],
    });

    expect(migrated.colonizers[0].jobPriorities).toEqual({
      Mine: 3,
      Farm: 0,
      Haul: 0,
      Build: 0,
      Craft: 0,
    });
  });
});

describe('priority task selection', () => {
  it('chooses the highest available priority', () => {
    const colonist = createInitialState('sandbox').colonizers[0];
    colonist.jobPriorities = { Mine: 2, Farm: 1, Haul: 0, Build: 4, Craft: 3 };

    expect(selectHighestPriorityRole(colonist, {
      Mine: true, Farm: true, Haul: true, Build: true, Craft: true,
    })).toBe('Farm');

    colonist.jobPriorities.Farm = 0;
    expect(selectHighestPriorityRole(colonist, {
      Mine: true, Farm: false, Haul: true, Build: true, Craft: true,
    })).toBe('Mine');
  });

  it('falls back to priority 2 when priority 1 is unavailable', () => {
    const colonist = createInitialState('sandbox').colonizers[0];
    colonist.jobPriorities = { Mine: 1, Farm: 2, Haul: 0, Build: 0, Craft: 0 };

    expect(selectHighestPriorityRole(colonist, {
      Mine: false, Farm: true, Haul: false, Build: false, Craft: false,
    })).toBe('Farm');
  });
});
