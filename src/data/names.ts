export const FIRST_NAMES = [
  'Marcus', 'Devon', 'Trevor', 'Derrick', 'Brett', 'Jalen', 'Chase', 'Colt',
  'DeAndre', 'Zach', 'Malik', 'Travis', 'Aaron', 'Caleb', 'Jordan', 'Brandon',
  'Kyler', 'Cooper', 'Micah', 'Justin', 'Christian', 'Garrett', 'Davante',
  'Jamal', 'Brock', 'Josh', 'George', 'Myles', 'Austin', 'Nick', 'Anthony',
  'Fred', 'Cameron', 'Matthew', 'Desmond', 'Kenny', 'Isaiah', 'Tyler', 'Cole',
  'Darius', 'Trey', 'Bryce', 'Jayden', 'Drake', 'Darnell', 'Xavier', 'Nolan',
  'logan', 'Cade', 'Evan', 'Mason', 'Carter', 'Dylan', 'Gavin', 'Blake', 'Grant'
].map(n => n.charAt(0).toUpperCase() + n.slice(1));

export const LAST_NAMES = [
  'Jackson', 'Miller', 'Warner', 'Smith', 'Johnson', 'Williams', 'Brown', 'Jones',
  'Davis', 'Wilson', 'Anderson', 'Taylor', 'Thomas', 'Moore', 'Martin', 'Lee',
  'Thompson', 'White', 'Harris', 'Clark', 'Lewis', 'Robinson', 'Walker', 'Young',
  'Allen', 'King', 'Wright', 'Scott', 'Hill', 'Green', 'Adams', 'Nelson', 'Baker',
  'Hall', 'Campbell', 'Mitchell', 'Carter', 'Roberts', 'Phillips', 'Evans',
  'Turner', 'Parker', 'Edwards', 'Collins', 'Stewart', 'Morris', 'Murphy', 'Cook',
  'Rogers', 'Morgan', 'Reed', 'Bailey', 'Cooper', 'Richardson', 'Howard', 'Brooks'
];

export function getRandomName(): { firstName: string; lastName: string } {
  const firstName = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
  const lastName = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
  return { firstName, lastName };
}
