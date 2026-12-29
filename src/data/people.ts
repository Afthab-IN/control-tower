import type { Person } from '../domain/types';

/** Fictional Cedarline Health workforce and external audit team. */
export const PEOPLE: Person[] = [
  {
    id: 'p-renata',
    name: 'Renata Okafor',
    title: 'Compliance and Privacy Lead',
    department: 'Leadership',
    roles: ['admin', 'owner'],
    email: 'renata.okafor@cedarlinehealth.example',
  },
  {
    id: 'p-owen',
    name: 'Owen Castellanos',
    title: 'Internal Auditor (contract)',
    department: 'Finance',
    roles: ['admin'],
    email: 'owen.castellanos@cedarlinehealth.example',
  },
  {
    id: 'p-margaret',
    name: 'Margaret Ellison',
    title: 'Chief Executive Officer',
    department: 'Leadership',
    roles: ['owner'],
    email: 'margaret.ellison@cedarlinehealth.example',
  },
  {
    id: 'p-marcus',
    name: 'Marcus Delgado',
    title: 'IT Manager and Security Official',
    department: 'IT',
    roles: ['owner'],
    email: 'marcus.delgado@cedarlinehealth.example',
  },
  {
    id: 'p-daniel',
    name: 'Daniel Osei',
    title: 'Systems Administrator',
    department: 'IT',
    roles: ['owner'],
    email: 'daniel.osei@cedarlinehealth.example',
  },
  {
    id: 'p-ines',
    name: 'Ines Park',
    title: 'IT Support Specialist',
    department: 'IT',
    roles: ['owner'],
    email: 'ines.park@cedarlinehealth.example',
  },
  {
    id: 'p-tamara',
    name: 'Tamara Lindqvist',
    title: 'HR Director',
    department: 'HR',
    roles: ['owner'],
    email: 'tamara.lindqvist@cedarlinehealth.example',
  },
  {
    id: 'p-samuel',
    name: 'Samuel Brightwater',
    title: 'Director of Practice Operations',
    department: 'Leadership',
    roles: ['owner'],
    email: 'samuel.brightwater@cedarlinehealth.example',
  },
  {
    id: 'p-jonah',
    name: 'Jonah Feldman',
    title: 'Chief Financial Officer',
    department: 'Finance',
    roles: ['owner'],
    email: 'jonah.feldman@cedarlinehealth.example',
  },
  {
    id: 'p-celeste',
    name: 'Dr. Celeste Moreau',
    title: 'Chief Medical Officer',
    department: 'Clinical',
    roles: ['owner'],
    email: 'celeste.moreau@cedarlinehealth.example',
  },
  {
    id: 'p-helen',
    name: 'Helen Vasquez',
    title: 'Senior Manager, Halvorsen & Pike LLP',
    department: 'External audit',
    roles: ['auditor'],
    email: 'hvasquez@halvorsenpike.example',
  },
  {
    id: 'p-kofi',
    name: 'Kofi Mensah',
    title: 'Senior Associate, Halvorsen & Pike LLP',
    department: 'External audit',
    roles: ['auditor'],
    email: 'kmensah@halvorsenpike.example',
  },
];

const byId = new Map(PEOPLE.map((p) => [p.id, p]));

export function person(id: string): Person {
  return (
    byId.get(id) ?? {
      id,
      name: 'Unknown person',
      title: '',
      department: '',
      roles: [],
      email: '',
    }
  );
}

export function peopleFor(role: Person['roles'][number]): Person[] {
  return PEOPLE.filter((p) => p.roles.includes(role));
}
