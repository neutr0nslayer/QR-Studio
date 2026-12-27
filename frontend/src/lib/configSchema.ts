import {
  DEFAULT_DESIGN,
  DEFAULT_LOGO,
  DEFAULT_PROFILE_THEME,
  type SavedRecord,
} from '../types';

export interface JsonImportResult {
  ok: boolean;
  records: SavedRecord[];
  errors: string[];
  warnings: string[];
}

export function exportSingleRecordJson(record: SavedRecord): string {
  const payload = {
    version: '1.0',
    type: record.type,
    id: record.id,
    name: record.name,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    ...(record.qr ? { qr: record.qr } : {}),
    ...(record.profile ? { profile: record.profile } : {}),
    design: {
      ...record.design,
      error_correction: record.design.errorCorrection,
      logo_position: 'center',
    },
    logo: record.logo,
  };
  return JSON.stringify(payload, null, 2);
}

export function exportBundleJson(records: SavedRecord[]): string {
  const payload = {
    version: '1.0',
    type: 'bundle',
    exportedAt: new Date().toISOString(),
    items: records.map((r) => JSON.parse(exportSingleRecordJson(r))),
  };
  return JSON.stringify(payload, null, 2);
}

function normalizeRecord(raw: Record<string, unknown>, warnings: string[]): SavedRecord | null {
  const recType = raw.type;
  if (recType !== 'qr_config' && recType !== 'social_profile') {
    return null;
  }

  const now = new Date().toISOString();
  const rawDesign = (raw.design && typeof raw.design === 'object' ? raw.design : {}) as Record<
    string,
    unknown
  >;
  const ec =
    (typeof rawDesign.errorCorrection === 'string' && rawDesign.errorCorrection) ||
    (typeof rawDesign.error_correction === 'string' && rawDesign.error_correction) ||
    DEFAULT_DESIGN.errorCorrection;

  const design = {
    ...DEFAULT_DESIGN,
    ...rawDesign,
    errorCorrection: (['L', 'M', 'Q', 'H'].includes(ec) ? ec : 'M') as SavedRecord['design']['errorCorrection'],
  };

  const rawLogo = (raw.logo && typeof raw.logo === 'object' ? raw.logo : {}) as Record<string, unknown>;
  const logo = {
    ...DEFAULT_LOGO,
    ...rawLogo,
  };
  if (typeof logo.dataUrl === 'string' && logo.dataUrl.length > 1_500_000) {
    warnings.push('Embedded logo image was very large (>1.5 MB); consider using a smaller asset.');
  }

  const record: SavedRecord = {
    id: typeof raw.id === 'string' && raw.id ? raw.id : crypto.randomUUID(),
    version: '1.0',
    type: recType,
    name:
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim()
        : recType === 'social_profile'
          ? 'Imported Social Profile'
          : 'Imported QR Configuration',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: now,
    design,
    logo,
  };

  if (recType === 'qr_config' && raw.qr && typeof raw.qr === 'object') {
    const q = raw.qr as Record<string, unknown>;
    record.qr = {
      qrType: (typeof q.qrType === 'string' ? q.qrType : 'url') as NonNullable<SavedRecord['qr']>['qrType'],
      fields: (q.fields && typeof q.fields === 'object' ? q.fields : {}) as Record<string, string>,
      encodedContent:
        typeof q.encodedContent === 'string'
          ? q.encodedContent
          : typeof q.content === 'string'
            ? q.content
            : '',
    };
  }

  if (recType === 'social_profile' && raw.profile && typeof raw.profile === 'object') {
    const p = raw.profile as Record<string, unknown>;
    const rawLinks = Array.isArray(p.links) ? p.links : [];
    const links = rawLinks
      .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
      .map((l, idx) => ({
        id: typeof l.id === 'string' ? l.id : `imported-${idx}-${Date.now()}`,
        platform: typeof l.platform === 'string' ? l.platform : 'custom',
        title: typeof l.title === 'string' ? l.title : typeof l.platform === 'string' ? l.platform : 'Link',
        url: typeof l.url === 'string' ? l.url : '',
        enabled: typeof l.enabled === 'boolean' ? l.enabled : true,
      }))
      .filter((l) => l.url && /^https?:\/\//i.test(l.url));

    record.profile = {
      name: typeof p.name === 'string' ? p.name : 'Imported Profile',
      bio: typeof p.bio === 'string' ? p.bio : '',
      avatarDataUrl: typeof p.avatarDataUrl === 'string' ? p.avatarDataUrl : undefined,
      email: typeof p.email === 'string' ? p.email : '',
      phone: typeof p.phone === 'string' ? p.phone : '',
      website: typeof p.website === 'string' ? p.website : '',
      hostedUrl: typeof p.hostedUrl === 'string' ? p.hostedUrl : '',
      links,
      theme: {
        ...DEFAULT_PROFILE_THEME,
        ...(p.theme && typeof p.theme === 'object' ? (p.theme as Record<string, unknown>) : {}),
      },
    };
    if (!raw.name && record.profile.name) {
      record.name = record.profile.name;
    }
  }

  return record;
}

export function validateAndParseConfigJson(jsonText: string): JsonImportResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (jsonText.length > 5 * 1024 * 1024) {
    return { ok: false, records: [], errors: ['JSON file exceeds maximum size (5 MB).'], warnings };
  }

  const lower = jsonText.toLowerCase();
  if (lower.includes('<script') || lower.includes('javascript:')) {
    return {
      ok: false,
      records: [],
      errors: ['Security check failed: JSON contains disallowed script or javascript: content.'],
      warnings,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
      ok: false,
      records: [],
      errors: [`Invalid JSON format: ${err instanceof Error ? err.message : 'Parse error'}`],
      warnings,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, records: [], errors: ['Configuration root must be a JSON object.'], warnings };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.version !== '1.0') {
    errors.push(`Unsupported or missing version: '${String(obj.version ?? 'none')}'. Expected '1.0'.`);
  }

  const type = obj.type;
  if (type !== 'qr_config' && type !== 'social_profile' && type !== 'bundle') {
    errors.push(`Unsupported configuration type: '${String(type ?? 'none')}'.`);
  }

  if (errors.length > 0) {
    return { ok: false, records: [], errors, warnings };
  }

  const records: SavedRecord[] = [];
  if (type === 'bundle') {
    if (!Array.isArray(obj.items) || obj.items.length === 0) {
      return { ok: false, records: [], errors: ['Bundle configuration contains no items.'], warnings };
    }
    for (const item of obj.items) {
      if (item && typeof item === 'object') {
        const rec = normalizeRecord(item as Record<string, unknown>, warnings);
        if (rec) records.push(rec);
      }
    }
  } else {
    const rec = normalizeRecord(obj, warnings);
    if (rec) records.push(rec);
  }

  if (records.length === 0) {
    errors.push('No valid QR or social profile configurations found in JSON.');
  }

  return { ok: errors.length === 0, records, errors, warnings };
}
