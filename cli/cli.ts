#! /usr/bin/env node
// First: server/db reads the database settings when it's imported.
import 'dotenv/config';
import { Command } from 'commander';
const program = new Command();

import { makeResetLink } from './actions/account';
import { indexCatalog, refreshCatalog } from './actions/catalog';
import { populateCountries, populateLanguages } from './actions/populate';

import {
  createOAuthClient,
  deleteOAuthClient,
  listOAuthClients,
} from './actions/oauth';
import { upgrade, upgradeBefore } from './actions/upgrade';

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

program
  .command('reset-link')
  .description('Make a link with which somebody can choose a new password')
  .argument('<username>')
  .option('-u, --url <url>', 'Address of the site')
  .action(makeResetLink);

program
  .command('catalog:refresh')
  .description('Fetch titles without translations from TMDB again')
  .option('-a, --all', 'Every film and series')
  .action(refreshCatalog);

program
  .command('search:index')
  .description('Fill the search index with every title')
  .action(indexCatalog);

program
  .command('upgrade:before')
  .description('December 2026, step 1: before `prisma db push`')
  .action(upgradeBefore);

program
  .command('upgrade')
  .description('December 2026, step 2: after `prisma db push`, and once more when the new version runs')
  .action(upgrade);

program.parse(process.argv);
