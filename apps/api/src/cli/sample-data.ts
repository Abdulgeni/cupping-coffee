import 'reflect-metadata';
import { connect } from '../db/client.js';
import { readEnv } from '../env.js';
import { addSample, removeSample, SampleError } from '../sample/sample-data.js';

const what = process.argv[2];
if (what !== 'add' && what !== 'remove') {
  console.error('Use: bash scripts/sample-data.sh add   (or remove)');
  process.exit(1);
}

const { db, close } = connect(readEnv().DATABASE_URL);
try {
  if (what === 'add') {
    await addSample(db);
    console.log('SAMPLE DATA ADDED');
  } else {
    await removeSample(db);
    console.log('SAMPLE DATA REMOVED');
  }
} catch (error) {
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
  console.error(
    error instanceof SampleError
      ? error.message
      : `It did not finish: ${cause instanceof Error ? cause.message : cause}. Run it again.`,
  );
  process.exitCode = 1;
} finally {
  await close();
}
