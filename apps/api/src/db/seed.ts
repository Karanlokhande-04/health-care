import 'dotenv/config';
import { loadEnv } from '../config/env.js';
import { closePool, getPool } from './pool.js';
import { hashPassword } from '../lib/crypto.js';
import { PostgresOpdRepository } from '../repositories/postgres.js';

async function main() {
  const env = loadEnv();
  const rawSeedPass = process.env.SEED_DEFAULT_PASSWORD?.trim();
  if (env.NODE_ENV === 'production') {
    if (process.env.ALLOW_PROD_SEED !== '1' || !rawSeedPass || rawSeedPass.length < 12) {
      throw new Error(
        'Refusing to run seed in production without ALLOW_PROD_SEED=1 and SEED_DEFAULT_PASSWORD (12+ chars).'
      );
    }
  }
  const repo = new PostgresOpdRepository(getPool(env));
  const defaultPass = rawSeedPass || 'VitalCare@2026';
  const passHash = await hashPassword(defaultPass);
  const sysActor = { actorUserId: null, ipAddress: '127.0.0.1', userAgent: 'seed-cli', requestId: 'seed' };

  await repo.getHospitalSettings();
  const existingDepts = await repo.listDepartments();
  let genDept = existingDepts.find((d) => d.code === 'GEN');
  if (!genDept) {
    genDept = await repo.createDepartment({ code: 'GEN', name: 'General Medicine' }, sysActor);
  }
  if (!existingDepts.find((d) => d.code === 'PED')) {
    await repo.createDepartment({ code: 'PED', name: 'Pediatrics' }, sysActor);
  }
  if (!existingDepts.find((d) => d.code === 'CARD')) {
    await repo.createDepartment({ code: 'CARD', name: 'Cardiology' }, sysActor);
  }

  const ensureUser = async (data: Parameters<typeof repo.createStaff>[0]) => {
    const existing = await repo.findUserByEmail(data.email);
    if (existing) return existing.id;
    const created = await repo.createStaff(data, sysActor);
    return created.id;
  };

  await ensureUser({
    email: 'admin@hospital.local',
    phone: '+919800000001',
    fullName: 'Hospital Administrator',
    role: 'ADMIN',
    passwordHash: passHash,
    maxDiscountInr: 100000,
    consultationFeeInr: 0,
    followUpFreeDays: 0,
    slotDurationMinutes: 15,
  });

  await ensureUser({
    email: 'reception@hospital.local',
    phone: '+919800000002',
    fullName: 'Priya Deshmukh (Front Desk)',
    role: 'RECEPTION',
    passwordHash: passHash,
    maxDiscountInr: 100,
    consultationFeeInr: 0,
    followUpFreeDays: 0,
    slotDurationMinutes: 15,
  });

  const doctorId = await ensureUser({
    email: 'doctor@hospital.local',
    phone: '+919800000003',
    fullName: 'Dr. Arjun Kulkarni',
    role: 'DOCTOR',
    passwordHash: passHash,
    nmcRegNumber: 'MMC-2016-04-1982',
    qualification: 'MBBS, MD (Internal Medicine)',
    maxDiscountInr: 500,
    departmentId: genDept.id,
    consultationFeeInr: 500,
    followUpFreeDays: 7,
    slotDurationMinutes: 15,
  });

  await repo.updateDoctorPreferences(
    doctorId,
    {
      favoriteMedicines: [
        {
          medicineName: 'Tab. Paracetamol 500 mg',
          dosage: '500 mg',
          timingMorning: true,
          timingAfternoon: true,
          timingNight: true,
          foodTiming: 'AFTER_FOOD',
          durationDays: 3,
          instructions: 'Take for fever > 100°F',
        },
        {
          medicineName: 'Cap. Pantoprazole 40 mg',
          dosage: '40 mg',
          timingMorning: true,
          timingAfternoon: false,
          timingNight: false,
          foodTiming: 'BEFORE_FOOD',
          durationDays: 7,
          instructions: 'Empty stomach 30 min before breakfast',
        },
        {
          medicineName: 'Tab. Cetirizine 10 mg',
          dosage: '10 mg',
          timingMorning: false,
          timingAfternoon: false,
          timingNight: true,
          foodTiming: 'AFTER_FOOD',
          durationDays: 5,
          instructions: 'May cause mild drowsiness',
        },
        {
          medicineName: 'ORS Sachet (Electral)',
          dosage: '1 sachet in 1L water',
          timingMorning: true,
          timingAfternoon: true,
          timingNight: true,
          foodTiming: 'ANYTIME',
          durationDays: 3,
          instructions: 'Sip frequently throughout the day',
        },
      ],
      noteTemplates: [
        {
          title: 'Acute Viral Fever',
          chiefComplaint: 'Fever with body ache since 2 days',
          clinicalNotes: 'Hydration adequate, throat mildly congested, chest clear bilaterally.',
          diagnosis: 'Acute Viral Upper Respiratory Infection',
          advice: 'Adequate rest, warm fluids, tepid sponging if fever > 101°F. Return if breathlessness or persistent high fever > 3 days.',
        },
        {
          title: 'Routine Follow-Up (HTN)',
          chiefComplaint: 'Follow-up for blood pressure check',
          clinicalNotes: 'Compliant with medication, no dizziness or chest pain.',
          diagnosis: 'Essential Hypertension (Controlled)',
          advice: 'Continue low-sodium diet, daily 30-min walk, log BP twice weekly.',
        },
      ],
    },
    sysActor
  );

  console.log(`Seed complete for ${env.HOSPITAL_NAME}.`);
  console.log('Seeded accounts (change passwords immediately in production!):');
  console.log('  ADMIN     : admin@hospital.local');
  console.log('  RECEPTION : reception@hospital.local');
  console.log('  DOCTOR    : doctor@hospital.local');
  if (!process.env.SEED_DEFAULT_PASSWORD) {
    console.log(`  DEFAULT PW: ${defaultPass}`);
  }
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
