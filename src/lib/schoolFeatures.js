/** Must match backend <see cref="SchoolFeatureKeys" /> */
export const SCHOOL_FEATURE_KEYS = {
  WhatsAppBasic: 'WhatsApp.Basic',
  WhatsAppPremium: 'WhatsApp.Premium',
};

/** Default rows for Super Admin “School features” when GET …/features returns no catalog items (new schools). */
const DEFAULT_SCHOOL_FEATURE_ROWS = [
  {
    key: SCHOOL_FEATURE_KEYS.WhatsAppBasic,
    displayName: 'WhatsApp Basic',
    description:
      'In-app wa.me links (fee reminders, attendance alerts, leave nudges) using parent/staff mobile numbers.',
  },
  {
    key: SCHOOL_FEATURE_KEYS.WhatsAppPremium,
    displayName: 'WhatsApp Premium',
    description:
      'Provider or server-side WhatsApp delivery when your API supports it (separate from Basic links).',
  },
];

/**
 * Normalize GET /superadmin/schools/{id}/features (and similar) into UI rows.
 * Handles: data.items[], data.Items[], data.features map, or a flat boolean map; always includes WhatsApp rows.
 */
export function buildSchoolFeatureCatalogFromApi(payload) {
  const metaByKey = new Map();

  const root = payload?.data ?? payload?.Data ?? payload;
  if (root && typeof root === 'object' && !Array.isArray(root)) {
    const items = root.items ?? root.Items ?? root.catalog ?? root.Catalog;
    if (Array.isArray(items)) {
      for (const i of items) {
        const k = i.key ?? i.Key;
        if (!k) continue;
        metaByKey.set(String(k), {
          displayName: i.displayName ?? i.DisplayName ?? String(k),
          description: i.description ?? i.Description ?? '',
          isEnabled: Boolean(i.isEnabled ?? i.IsEnabled),
        });
      }
    }

    const featObj = root.features ?? root.Features;
    if (featObj && typeof featObj === 'object' && !Array.isArray(featObj)) {
      for (const [k, v] of Object.entries(featObj)) {
        const key = String(k);
        const prev = metaByKey.get(key);
        const en = typeof v === 'boolean' ? v : Boolean(v?.isEnabled ?? v?.IsEnabled);
        metaByKey.set(key, {
          displayName: prev?.displayName ?? key,
          description: prev?.description ?? '',
          isEnabled: en,
        });
      }
    }
  }

  const rows = [];
  for (const def of DEFAULT_SCHOOL_FEATURE_ROWS) {
    const o = metaByKey.get(def.key);
    rows.push({
      key: def.key,
      displayName: o?.displayName ?? def.displayName,
      description: o?.description || def.description,
      isEnabled: o?.isEnabled ?? false,
    });
    metaByKey.delete(def.key);
  }

  for (const [key, o] of metaByKey) {
    rows.push({
      key,
      displayName: o.displayName,
      description: o.description,
      isEnabled: o.isEnabled,
    });
  }

  return rows;
}

/**
 * Client-side WhatsApp (wa.me links, fee reminders, etc.).
 * Hidden when SuperAdmin disables WhatsApp Basic for the school.
 */
export function canShowWhatsAppBasicClientUi(hasSchoolFeature) {
  if (typeof hasSchoolFeature !== 'function') return false;
  return hasSchoolFeature(SCHOOL_FEATURE_KEYS.WhatsAppBasic) === true;
}

