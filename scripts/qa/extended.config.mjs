const config = {esbuild:{jsx:'automatic'},resolve:{alias:{'@':process.cwd()+'/src'}},test:{include:['scripts/qa/extended.test.mjs'],testTimeout:30000}};
export default config;
