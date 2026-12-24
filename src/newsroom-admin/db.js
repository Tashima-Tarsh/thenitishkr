import Dexie from 'dexie';

export const newsroomDb = new Dexie('thenitishkr_newsroom_v3');

newsroomDb.version(1).stores({
  drafts: 'id, slug, status, lang, isTrashed, updatedAt',
  revisions: 'id, draftId, createdAt',
  media: 'id, folder, sha256, createdAt',
  research: 'id, collectionName, visibility, sha256, createdAt',
  researchPages: 'id, documentId, pageNumber',
  sources: 'id, name, credibility',
  profiles: 'id, name, isDefault',
  activity: 'id, action, createdAt',
  settings: 'key',
});

export async function saveLocalDraft(draft) {
  const now = new Date().toISOString();
  const record = {
    ...draft,
    id: draft.id || `drf_${Date.now().toString(36)}`,
    isTrashed: draft.isTrashed ? 1 : 0,
    updatedAt: now,
    createdAt: draft.createdAt || now,
  };
  await newsroomDb.drafts.put(record);
  return record;
}

export async function listLocalDrafts({ includeTrashed = false } = {}) {
  const all = await newsroomDb.drafts.orderBy('updatedAt').reverse().toArray();
  return includeTrashed ? all : all.filter(d => !d.isTrashed);
}

export async function saveLocalRevision(draftId, label, payload) {
  const rec = {
    id: `rev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    draftId,
    label: label || 'Autosave snapshot',
    payload,
    createdAt: new Date().toISOString(),
  };
  await newsroomDb.revisions.put(rec);
  return rec;
}
