#! /usr/bin/env node
// First: server/db reads the database settings when it's imported.
import 'dotenv/config';
import { Command } from 'commander';
const program = new Command();

import { populateCountries, populateLanguages } from './actions/populate';

import {
  createOAuthClient,
  deleteOAuthClient,
  listOAuthClients,
} from './actions/oauth';

program
  .command('populate:languages')
  .description('Populate the database with all languages')
  .option('-f, --file <path>', 'File path override')
  .action(populateLanguages);

program
  .command('populate:countries')
  .description('Populate the database with all countries')
  .option('-f, --file <path>', 'File path override')
  .action(populateCountries);

program
  .command('oauth:client:create')
  .description('Register an app that can connect to Medialog accounts (OAuth2)')
  .requiredOption('-n, --name <name>', 'Name shown on the consent screen')
  .requiredOption('-r, --redirect-uri <uri...>', 'Allowed redirect URI(s), matched exactly')
  .action(createOAuthClient);

program
  .command('oauth:client:list')
  .description('List registered OAuth apps')
  .action(listOAuthClients);

program
  .command('oauth:client:delete')
  .description('Delete an OAuth app and every token it was given')
  .argument('<clientId>')
  .action(deleteOAuthClient);

program.parse(process.argv);
