import { describe, it, expect } from 'vitest';
import { RemotePostgresDatabaseClient } from '../../../src/infrastructure/persistence/postgres/RemotePostgresDatabaseClient.js';

function createTrackingPool() {
  let poolInFlight = 0;
  let poolMaxInFlight = 0;
  let clientInFlight = 0;
  let clientMaxInFlight = 0;
  const executedSql: string[] = [];
  let released = false;

  const mockClient = {
    query: async (sql: string) => {
      if (released) {
        throw new Error(`Query invoked on released client for: ${sql}`);
      }
      executedSql.push(sql);
      clientInFlight++;
      if (clientInFlight > clientMaxInFlight) {
        clientMaxInFlight = clientInFlight;
      }
      if (clientInFlight > 1) {
        clientInFlight--;
        throw new Error(
          `Concurrent client.query() detected (inFlight=${clientInFlight + 1}) for: ${sql}`
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
      clientInFlight--;
      if (sql.includes('FAIL_ME')) {
        throw new Error('Simulated SQL error');
      }
      return { rows: [{ sql }], rowCount: 1 };
    },
    release: () => {
      released = true;
    }
  };

  const mockPool = {
    connect: async () => mockClient,
    query: async (sql: string) => {
      poolInFlight++;
      if (poolInFlight > poolMaxInFlight) {
        poolMaxInFlight = poolInFlight;
      }
      await new Promise((resolve) => setTimeout(resolve, 15));
      poolInFlight--;
      return { rows: [{ sql }], rowCount: 1 };
    },
    end: async () => {}
  };

  return {
    mockPool,
    getStats: () => ({
      poolMaxInFlight,
      clientMaxInFlight,
      executedSql: [...executedSql],
      released
    })
  };
}

describe('RemotePostgresDatabaseClient session serialization', () => {
  it('serializes concurrent Promise.all queries and execs inside withSession()', async () => {
    const { mockPool, getStats } = createTrackingPool();
    const db = new RemotePostgresDatabaseClient({ pool: mockPool });

    const results = await db.withSession(async (session) => {
      const [r1, r2, r3] = await Promise.all([
        session.query('SELECT 1'),
        session.query('SELECT 2'),
        session.exec('SELECT 3')
      ]);
      return [r1.rows[0], r2.rows[0], r3];
    });

    const stats = getStats();
    expect(stats.clientMaxInFlight).toBe(1);
    expect(stats.released).toBe(true);
    expect(stats.executedSql).toEqual(['SELECT 1', 'SELECT 2', 'SELECT 3']);
    expect(results[0]).toEqual({ sql: 'SELECT 1' });
    expect(results[1]).toEqual({ sql: 'SELECT 2' });
  });

  it('recovers queue tail after a rejected query so subsequent queries and ROLLBACK run', async () => {
    const { mockPool, getStats } = createTrackingPool();
    const db = new RemotePostgresDatabaseClient({ pool: mockPool });

    await expect(
      db.withSession(async (session) => {
        await session.transaction(async (tx) => {
          await expect(
            Promise.all([tx.query('SELECT FAIL_ME'), tx.query('SELECT AFTER_FAIL')])
          ).rejects.toThrow('Simulated SQL error');
          throw new Error('Abort tx');
        });
      })
    ).rejects.toThrow('Abort tx');

    const stats = getStats();
    expect(stats.clientMaxInFlight).toBe(1);
    expect(stats.released).toBe(true);
    expect(stats.executedSql).toEqual([
      'BEGIN;',
      'SELECT FAIL_ME',
      'SELECT AFTER_FAIL',
      'ROLLBACK;'
    ]);
  });

  it('executes Promise.all inside session.transaction() without deadlock', async () => {
    const { mockPool, getStats } = createTrackingPool();
    const db = new RemotePostgresDatabaseClient({ pool: mockPool });

    await db.withSession(async (session) => {
      await session.transaction(async (tx) => {
        await Promise.all([tx.query('SELECT A'), tx.query('SELECT B')]);
      });
    });

    const stats = getStats();
    expect(stats.clientMaxInFlight).toBe(1);
    expect(stats.executedSql).toEqual(['BEGIN;', 'SELECT A', 'SELECT B', 'COMMIT;']);
  });

  it('drains queued queries before releasing client when Promise.all rejects early', async () => {
    const { mockPool, getStats } = createTrackingPool();
    const db = new RemotePostgresDatabaseClient({ pool: mockPool });

    await expect(
      db.withSession(async (session) => {
        await Promise.all([session.query('SELECT FAIL_ME'), session.query('SELECT DRAINED')]);
      })
    ).rejects.toThrow('Simulated SQL error');

    const stats = getStats();
    expect(stats.released).toBe(true);
    expect(stats.executedSql).toEqual(['SELECT FAIL_ME', 'SELECT DRAINED']);
  });

  it('preserves concurrent pool.query() execution outside withSession()', async () => {
    const { mockPool, getStats } = createTrackingPool();
    const db = new RemotePostgresDatabaseClient({ pool: mockPool });

    await Promise.all([db.query('SELECT P1'), db.query('SELECT P2'), db.query('SELECT P3')]);

    const stats = getStats();
    expect(stats.poolMaxInFlight).toBeGreaterThan(1);
  });
});
