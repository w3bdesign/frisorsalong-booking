import { DataSource, DataSourceOptions } from "typeorm";
import { databaseSsl } from '../../config/database-ssl';
import { config } from 'dotenv';
import { createAdminUser } from "./create-admin-user.seed";
import { createInitialData } from "./create-initial-data.seed";
import { createShopCode } from "./create-shop-code.seed";
import { createSampleBookings } from "./create-sample-bookings.seed";
import { createSampleOrders } from "./create-sample-orders.seed";
import { Booking } from "../../bookings/entities/booking.entity";

// Load environment variables
config();

/** Safely extract an error message from an unknown caught value */
function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  return 'Unknown error';
}

export const createDataSource = (): DataSource => {
  const options: DataSourceOptions = {
    type: 'postgres',
    url: process.env.DATABASE_URL,
    entities: ['src/**/*.entity{.ts,.js}'],
    synchronize: false,
    ssl: databaseSsl(process.env.DATABASE_SSL),
  };

  if (!options.url) {
    throw new Error('DATABASE_URL environment variable is not set');
  }

  try {
    return new DataSource(options);
  } catch (error: unknown) {
    throw new Error(`Failed to create DataSource: ${getErrorMessage(error)}`);
  }
};

export const runSeeds = async (dataSource: DataSource): Promise<boolean> => {

  try {
    await dataSource.initialize();
    console.log('Connected to database');

    // Create admin user first
    console.log('Creating admin user...');
    await createAdminUser(dataSource);

    // Shop code used by the public walk-in and payment flows
    console.log('Creating shop code...');
    await createShopCode(dataSource);

    // Create initial data (services, employees)
    console.log('Creating initial data...');
    await createInitialData(dataSource);

    // Sample bookings and orders only go into an empty development database,
    // so the seed can be re-run safely and a real salon starts with no fake
    // customers.
    if (process.env.NODE_ENV === 'production') {
      console.log('Production; skipping sample bookings and orders');
    } else if ((await dataSource.getRepository(Booking).count()) > 0) {
      console.log('Bookings already exist; skipping sample bookings and orders');
    } else {
      console.log('Creating sample bookings...');
      await createSampleBookings(dataSource);

      console.log('Creating sample orders...');
      await createSampleOrders(dataSource);
    }

    console.log('All seeds completed successfully');
    return true;
  } catch (error: unknown) {
    const errorMessage = getErrorMessage(error);
    console.error('Error running seeds:', errorMessage);
    throw new Error(`Seed operation failed: ${errorMessage}`);
  }
};

/** CLI entry: seeds the database from DATABASE_URL and exits with 0 on success, 1 on failure. */
export async function runSeedCli(): Promise<void> {
  let dataSource: DataSource;
  try {
    dataSource = createDataSource();
  } catch (error: unknown) {
    console.error('Failed to create DataSource:', getErrorMessage(error));
    process.exit(1);
    return;
  }

  try {
    await runSeeds(dataSource);
    await dataSource.destroy();
    process.exit(0);
  } catch (error: unknown) {
    console.error('Seed process failed:', getErrorMessage(error));
    process.exit(1);
  }
}
