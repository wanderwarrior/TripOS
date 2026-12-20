import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
const work = 'scripts/qa/dist'
mkdirSync(work,{recursive:true})
const schema = readFileSync('prisma/schema.prisma','utf8')
const previous = schema.replace(/^  (proposalStyle|previewSignupAt|previewReadyAt|upgradeOpenedAt|checkoutStartedAt|firstPaidAt|renewalStoppedAt|previewUsedAt|generationMonth|generationCount|pendingPlan|trialReminderAt|billingNoticeAt) .*\n/gm,'').replace('invoiceNumber   String?', 'invoiceNumber   String? @unique')
  .replace('  @@unique([agencyId, invoiceNumber])','')
if (previous === schema) throw Error('Invoice schema changed. Review migration fixture.')
const run = (bin,args) => execFileSync(resolve('node_modules/.bin',bin), args, {
  stdio: ['ignore','pipe','inherit'], encoding:'utf8',
  env: {...process.env, DATABASE_URL:'postgresql://invalid.invalid/qa', DIRECT_URL:'postgresql://invalid.invalid/qa'}
})
for (const [kind, model] of [['before',previous],['schema',schema]]) {
  const file = work+'/'+kind+'.prisma'
  writeFileSync(file,model.replace('generator client {','generator client {\n  previewFeatures = ["driverAdapters"]\n  output = "./client"'))
  writeFileSync(work+'/'+kind+'.sql',run('prisma',['migrate','diff','--from-empty','--to-schema-datamodel',file,'--script']))
  if(kind==='schema') run('prisma',['generate','--schema',file])
}
try {
  console.log(run('vitest',['run','--config','scripts/qa/local.config.mjs','--reporter=verbose']))
} catch (err) {
  console.error(err.stdout)
  process.exitCode=1
}
