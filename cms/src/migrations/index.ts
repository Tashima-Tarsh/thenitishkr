import * as migration_20261224_123715_initial from './20261224_123715_initial';
import * as migration_20261224_213022_add_distribution_checkboxes from './20261224_213022_add_distribution_checkboxes';

export const migrations = [
  {
    up: migration_20261224_123715_initial.up,
    down: migration_20261224_123715_initial.down,
    name: '20261224_123715_initial',
  },
  {
    up: migration_20261224_213022_add_distribution_checkboxes.up,
    down: migration_20261224_213022_add_distribution_checkboxes.down,
    name: '20261224_213022_add_distribution_checkboxes'
  },
];
