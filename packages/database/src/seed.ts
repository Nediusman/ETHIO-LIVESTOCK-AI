import {
  ETHIOPIAN_BREEDS,
  ETHIOPIAN_REGIONS,
  LIVESTOCK_SPECIES,
  USER_ROLES,
} from '@ethio/shared';
import { createDbFromConnectionString } from './index.js';

export async function seedDatabase(connectionString: string): Promise<void> {
  const db = createDbFromConnectionString(connectionString);

  for (const roleCode of USER_ROLES) {
    await db
      .insertInto('roles')
      .values({
        code: roleCode,
        name: roleCode.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        tier: roleCode.includes('admin') || roleCode.includes('officer') ? roleCode.split('_')[0] : null,
      })
      .onConflict((oc) => oc.column('code').doNothing())
      .execute();
  }

  for (const sp of LIVESTOCK_SPECIES) {
    await db
      .insertInto('species')
      .values({
        code: sp,
        name: sp.charAt(0).toUpperCase() + sp.slice(1),
      })
      .onConflict((oc) => oc.column('code').doNothing())
      .execute();
  }

  const speciesRows = await db.selectFrom('species').select(['id', 'code']).execute();
  const speciesMap = new Map(speciesRows.map((r) => [r.code, r.id]));

  for (const breed of ETHIOPIAN_BREEDS) {
    const speciesId = speciesMap.get(breed.species);
    if (!speciesId) continue;
    await db
      .insertInto('breeds')
      .values({
        species_id: speciesId,
        code: breed.code,
        name: breed.name,
        origin: breed.origin,
        purpose: breed.purpose,
        is_indigenous: breed.isIndigenous,
      })
      .onConflict((oc) => oc.column('code').doNothing())
      .execute();
  }

  for (const reg of ETHIOPIAN_REGIONS) {
    const insertedReg = await db
      .insertInto('regions')
      .values({
        code: reg.code,
        name: reg.name,
        name_am: reg.nameAm,
        name_om: reg.nameOm,
        capital: reg.capital,
      })
      .onConflict((oc) => oc.column('code').doNothing())
      .returning('id')
      .executeTakeFirst();

    const regionRow =
      insertedReg ??
      (await db.selectFrom('regions').select('id').where('code', '=', reg.code).executeTakeFirst());
    if (!regionRow) continue;

    for (const z of reg.zones) {
      const insertedZone = await db
        .insertInto('zones')
        .values({ region_id: regionRow.id, code: z.code, name: z.name })
        .onConflict((oc) => oc.column('code').doNothing())
        .returning('id')
        .executeTakeFirst();
      const zoneRow =
        insertedZone ??
        (await db.selectFrom('zones').select('id').where('code', '=', z.code).executeTakeFirst());
      if (!zoneRow) continue;

      for (const w of z.woredas) {
        const insertedWoreda = await db
          .insertInto('woredas')
          .values({ zone_id: zoneRow.id, code: w.code, name: w.name })
          .onConflict((oc) => oc.column('code').doNothing())
          .returning('id')
          .executeTakeFirst();
        const woredaRow =
          insertedWoreda ??
          (await db.selectFrom('woredas').select('id').where('code', '=', w.code).executeTakeFirst());
        if (!woredaRow) continue;

        for (const kName of w.kebeles) {
          const existing = await db
            .selectFrom('kebeles')
            .select('id')
            .where('woreda_id', '=', woredaRow.id)
            .where('name', '=', kName)
            .executeTakeFirst();
          if (!existing) {
            await db.insertInto('kebeles').values({ woreda_id: woredaRow.id, name: kName }).execute();
          }
        }
      }
    }
  }

  console.log('Seeded roles, 6 species, Ethiopian breeds, and 14 Ethiopian regions.');
  await db.destroy();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL environment variable is required');
    process.exit(1);
  }
  seedDatabase(url).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
