import cvaAffectiveV1 from './data/cva-affective.v1.json' with { type: 'json' };
import sca2004V1 from './data/sca-2004.v1.json' with { type: 'json' };
import { type Protocol, ProtocolSchema } from './schema.js';

/** Every form and version ever released. Never edit a released file; add a new version. */
export const protocols: readonly Protocol[] = [cvaAffectiveV1, sca2004V1].map((data) =>
  ProtocolSchema.parse(data),
);

export function findProtocol(id: string, version?: number): Protocol | undefined {
  const matches = protocols.filter((p) => p.id === id && (!version || p.version === version));
  return matches.toSorted((a, b) => b.version - a.version)[0];
}
