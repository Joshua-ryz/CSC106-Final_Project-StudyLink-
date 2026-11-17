import bcrypt from 'bcryptjs';

const passwords = ['TestPass123', 'testpass123', 'Password123', 'password123', 'Test123456', 'test123456'];
const hashes = [
  '$2a$12$JzmzrJ4I5K4RZkWesG0XdOpSq/IPGUu.FQ7JdaRz/KevaVNtmzPFG',
  '$2a$12$N55MSa5o5vDUXnwELBk7M.Fbot22b85Fg2KVumFFX7MGrrJ7hzOXq',
  '$2a$12$8ZjbZbFGYPFM6jRlT.cVoO6Ir0Veybl2wFCUhQPxUaChcxV0f9in6',
  '$2a$12$iesGcwyIPDXqr2K4khtyO.RvR8xzyDXIR0xtEVpr3oARXNu1Jmeee',
  '$2a$12$4INwC0K7vaxpqLw2l90YrOVk5w.s2Kslq79fUurxXiXAt1jBCXqX.',
  '$2a$12$j6fnWC0xjwrqQya37KuVzePHJdwHzrkg5RsPKASK7fXF3JXIw.VLq'
];

async function test() {
  for (const hash of hashes) {
    for (const pwd of passwords) {
      const match = await bcrypt.compare(pwd, hash);
      if (match) console.log('Match found:', pwd, '->', hash.substring(0, 30));
    }
  }
}

test();