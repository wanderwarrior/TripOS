const config = {esbuild:{jsx:'automatic'},resolve:{alias:{'@':process.cwd()+'/src'}},test:{include:['scripts/qa/local.test.mjs','scripts/qa/trial.test.mjs','scripts/qa/ui.test.mjs'],testTimeout:30000}};
export default config;
