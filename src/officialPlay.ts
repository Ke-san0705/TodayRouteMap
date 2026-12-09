export function isOfficialAvailable(day: string, storage = localStorage): boolean {
  return storage.getItem(`trm_official_${day}`) === null;
}

export function consumeOfficialPlay(day: string, storage = localStorage): boolean {
  if (!isOfficialAvailable(day, storage)) return false;
  storage.setItem(`trm_official_${day}`, '1');
  return true;
}
