import * as migration_20261224_123715_initial from './20261224_123715_initial';

export const migrations = [
  {
    up: migration_20261224_123715_initial.up,
    down: migration_20261224_123715_initial.down,
    name: '20261224_123715_initial'
  },
];
