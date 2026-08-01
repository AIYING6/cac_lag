import type { Aircraft, CommunicationLink } from '../../../types/battlefield';

export function getAircraftFormationId(aircraft: Aircraft): string | null {
  const formationId = aircraft.formationInfo?.formation_id;
  return formationId ? String(formationId) : null;
}

/** Keep only links between aircraft that share the same formation_id. */
export function filterCommLinksByFormation(
  links: CommunicationLink[],
  aircrafts: Aircraft[],
): CommunicationLink[] {
  if (links.length === 0 || aircrafts.length === 0) return links;

  const formationById = new Map<string, string | null>();
  for (const aircraft of aircrafts) {
    formationById.set(aircraft.id, getAircraftFormationId(aircraft));
  }

  return links.filter((link) => {
    const fromFormationId = formationById.get(link.from_id);
    const toFormationId = formationById.get(link.to_id);
    if (!fromFormationId || !toFormationId) return false;
    return fromFormationId === toFormationId;
  });
}
