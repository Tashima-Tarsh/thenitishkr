import * as migration_20261224_123715_initial from './20261224_123715_initial';
import * as migration_20261224_213022_add_distribution_checkboxes from './20261224_213022_add_distribution_checkboxes';
import * as migration_20261224_213804_media_alt_optional from './20261224_213804_media_alt_optional';
import * as migration_20261225_095355_add_media_objectkey from './20261225_095355_add_media_objectkey';
import * as migration_20261225_172859_add_newsletter_audience_presets from './20261225_172859_add_newsletter_audience_presets';

export const migrations = [
  {
    up: migration_20261224_123715_initial.up,
    down: migration_20261224_123715_initial.down,
    name: '20261224_123715_initial',
  },
  {
    up: migration_20261224_213022_add_distribution_checkboxes.up,
    down: migration_20261224_213022_add_distribution_checkboxes.down,
    name: '20261224_213022_add_distribution_checkboxes',
  },
  {
    up: migration_20261224_213804_media_alt_optional.up,
    down: migration_20261224_213804_media_alt_optional.down,
    name: '20261224_213804_media_alt_optional',
  },
  {
    up: migration_20261225_095355_add_media_objectkey.up,
    down: migration_20261225_095355_add_media_objectkey.down,
    name: '20261225_095355_add_media_objectkey',
  },
  {
    up: migration_20261225_172859_add_newsletter_audience_presets.up,
    down: migration_20261225_172859_add_newsletter_audience_presets.down,
    name: '20261225_172859_add_newsletter_audience_presets'
  },
];
