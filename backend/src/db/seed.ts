import bcrypt from 'bcryptjs';
import type Database from 'better-sqlite3';
import { BookingRepository } from '../repositories/booking.repository';
import { EventRepository } from '../repositories/event.repository';
import { UserRepository } from '../repositories/user.repository';
import type { CreateEventInput, EventRecord } from '../types/models';

export interface SeedSummary {
  usersCreated: number;
  eventsCreated: number;
  bookingsCreated: number;
  totalUsers: number;
  totalEvents: number;
  totalBookings: number;
}

export const DEMO_CREDENTIALS = {
  admin: {
    name: 'StagePass Admin',
    email: 'admin@stagepass.dev',
    password: 'Admin@123'
  },
  user: {
    name: 'Aarav Patel',
    email: 'user@stagepass.dev',
    password: 'User@123'
  }
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;

function addDaysIso(base: Date, days: number, hourUtc = 14): string {
  const target = new Date(base.getTime() + days * DAY_MS);
  target.setUTCHours(hourUtc, 0, 0, 0);
  return target.toISOString();
}

function buildSeedEvents(now: Date): CreateEventInput[] {
  return [
    {
      eventCode: 'EVT-CONC-01',
      name: 'Prateek Kuhad: Silhouettes Tour',
      venue: 'NCPA Tata Theatre, Mumbai',
      category: 'concert',
      dateTime: addDaysIso(now, 6, 13),
      ticketPrice: 1499,
      seatsAvailable: 68
    },
    {
      eventCode: 'EVT-CONF-02',
      name: 'CraftConf India: Clean Code & TDD',
      venue: 'BIEC Convention Centre, Bengaluru',
      category: 'conference',
      dateTime: addDaysIso(now, 10, 4),
      ticketPrice: 2499,
      seatsAvailable: 140
    },
    {
      eventCode: 'EVT-SPRT-03',
      name: 'Pro Kabaddi Derby: Mumbai vs Pune',
      venue: 'NSCI Dome, Worli',
      category: 'sports',
      dateTime: addDaysIso(now, 14, 14),
      ticketPrice: 899,
      seatsAvailable: 6
    },
    {
      eventCode: 'EVT-THTR-04',
      name: 'Mughal-e-Azam: The Musical',
      venue: 'Jamshed Bhabha Theatre, Mumbai',
      category: 'theatre',
      dateTime: addDaysIso(now, 18, 13),
      ticketPrice: 1750,
      seatsAvailable: 42
    },
    {
      eventCode: 'EVT-CONC-05',
      name: 'A.R. Rahman: Live Symphony',
      venue: 'DY Patil Stadium, Navi Mumbai',
      category: 'concert',
      dateTime: addDaysIso(now, 24, 13),
      ticketPrice: 3200,
      seatsAvailable: 0
    },
    {
      eventCode: 'EVT-CONF-06',
      name: 'Design Systems & React Summit',
      venue: 'HICC Novotel, Hyderabad',
      category: 'conference',
      dateTime: addDaysIso(now, 30, 5),
      ticketPrice: 1899,
      seatsAvailable: 95
    },
    {
      eventCode: 'EVT-SPRT-07',
      name: 'Premier Badminton Open Finals',
      venue: 'Gachibowli Indoor Stadium, Hyderabad',
      category: 'sports',
      dateTime: addDaysIso(now, 35, 11),
      ticketPrice: 650,
      seatsAvailable: 120
    },
    {
      eventCode: 'EVT-PAST-08',
      name: 'Autumn Jazz & Blues Showcase',
      venue: 'Prithvi Theatre, Mumbai',
      category: 'concert',
      dateTime: addDaysIso(now, -7, 13),
      ticketPrice: 950,
      seatsAvailable: 25
    }
  ];
}

export async function seedDatabase(
  db: Database.Database,
  options: { now?: Date } = {}
): Promise<SeedSummary> {
  const now = options.now ?? new Date();
  const userRepo = new UserRepository(db);
  const eventRepo = new EventRepository(db);
  const bookingRepo = new BookingRepository(db);

  let usersCreated = 0;
  let adminUser = userRepo.findByEmail(DEMO_CREDENTIALS.admin.email);
  if (!adminUser) {
    adminUser = userRepo.create({
      name: DEMO_CREDENTIALS.admin.name,
      email: DEMO_CREDENTIALS.admin.email,
      passwordHash: await bcrypt.hash(DEMO_CREDENTIALS.admin.password, 10),
      role: 'admin'
    });
    usersCreated += 1;
  }

  let demoUser = userRepo.findByEmail(DEMO_CREDENTIALS.user.email);
  if (!demoUser) {
    demoUser = userRepo.create({
      name: DEMO_CREDENTIALS.user.name,
      email: DEMO_CREDENTIALS.user.email,
      passwordHash: await bcrypt.hash(DEMO_CREDENTIALS.user.password, 10),
      role: 'user'
    });
    usersCreated += 1;
  }

  const existingEvents = eventRepo.list({ includePast: true, nowIso: now.toISOString() });
  const eventsByCode = new Map<string, EventRecord>(
    existingEvents.map((ev) => [ev.eventCode.toUpperCase(), ev])
  );

  let eventsCreated = 0;
  for (const seedEvent of buildSeedEvents(now)) {
    const code = seedEvent.eventCode.toUpperCase();
    if (!eventsByCode.has(code)) {
      const created = eventRepo.create(seedEvent);
      eventsByCode.set(code, created);
      eventsCreated += 1;
    }
  }

  const existingUserBookings = bookingRepo.findByUserId(demoUser.id);
  const bookedEventIds = new Set(existingUserBookings.map((b) => b.eventId));
  let bookingsCreated = 0;

  const upcomingTarget = eventsByCode.get('EVT-CONC-01');
  if (upcomingTarget && !bookedEventIds.has(upcomingTarget.id)) {
    bookingRepo.bookTicketsAtomic({
      userId: demoUser.id,
      eventId: upcomingTarget.id,
      tickets: 2,
      nowIso: now.toISOString()
    });
    bookingsCreated += 1;
  }

  const pastTarget = eventsByCode.get('EVT-PAST-08');
  if (pastTarget && !bookedEventIds.has(pastTarget.id)) {
    const prePastBookingIso = new Date(Date.parse(pastTarget.dateTime) - 3 * DAY_MS).toISOString();
    bookingRepo.bookTicketsAtomic({
      userId: demoUser.id,
      eventId: pastTarget.id,
      tickets: 2,
      nowIso: prePastBookingIso
    });
    bookingsCreated += 1;
  }

  const totalUsers = (db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number }).count;
  const totalEvents = (db.prepare('SELECT COUNT(*) AS count FROM events').get() as { count: number }).count;
  const totalBookings = (db.prepare('SELECT COUNT(*) AS count FROM bookings').get() as { count: number }).count;

  return {
    usersCreated,
    eventsCreated,
    bookingsCreated,
    totalUsers,
    totalEvents,
    totalBookings
  };
}
