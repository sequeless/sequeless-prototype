// PROTOTYPE, throwaway. Seeds a local API with Persons, Projects and Tasks so the browse variants
// have something to search. Usage: node sequeless-ui/prototype/seed.mjs [http://localhost:8080]
const base = (process.argv[2] ?? 'http://localhost:8080') + '/api/objects';
const post = async (type, properties) => {
  const r = await fetch(`${base}/${type}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ properties }),
  });
  if (!r.ok) throw new Error(`${type} ${r.status} ${await r.text()}`);
  return (await r.json()).id;
};
const people = [];
for (const [name, email] of [
  ['Ada Okafor', 'ada@example.org'], ['Bram Visser', 'bram@example.org'], ['Chen Li', 'chen@example.org'],
  ['Dalia Haddad', 'dalia@example.org'], ['Emeka Nwosu', 'emeka@example.org'],
]) people.push(await post('Person', { name, email: [email] }));
const projects = [];
for (const [title, status] of [
  ['Warehouse relocation', 'green'], ['Customer portal redesign', 'amber'], ['Payroll migration', 'red'],
  ['Supplier onboarding', 'green'], ['Annual audit', 'amber'],
]) projects.push(await post('Project', { title: [title], status, owner: people[projects.length], description: [`${title} programme`] }));
const verbs = ['Draft', 'Review', 'Approve', 'Test', 'Deploy', 'Document', 'Migrate', 'Audit'];
const nouns = ['invoice template', 'access policy', 'data import', 'vendor contract', 'floor plan', 'login flow', 'payslip export', 'risk register'];
const statuses = ['open', 'open', 'in-progress', 'blocked', 'done'];
let n = 0;
for (let i = 0; i < 48; i++) {
  const day = String(1 + ((i * 7) % 28)).padStart(2, '0');
  const month = String(1 + (i % 6)).padStart(2, '0');
  await post('Task', {
    title: [`${verbs[i % verbs.length]} ${nouns[(i * 3) % nouns.length]}`],
    status: statuses[i % statuses.length],
    priority: 1 + (i % 5),
    estimatedHours: 2 + ((i * 5) % 38) + 0.5 * (i % 2),
    dueDate: `2027-${month}-${day}`,
    belongsToProject: projects[i % projects.length],
    ...(i % 6 === 5 ? {} : { assignedTo: people[i % people.length] }),
    description: [`Seeded task ${i + 1}`],
  });
  n++;
}
console.log(`seeded ${people.length} people, ${projects.length} projects, ${n} tasks`);
