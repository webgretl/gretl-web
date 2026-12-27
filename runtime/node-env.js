// --pre-js for Node builds (gretl-web E5): emscripten doesn't pass process.env to the program;
// copy the variables gretl reads (gretl_paths.c) so GRETL_HOME etc. work from the shell.
if (typeof process === 'object' && process.env) {
  Module.preRun = [].concat(Module.preRun || [], () => {
    for (const k of ['GRETL_HOME', 'HOME', 'GRETL_WORKDIR', 'GRETL_PLUGIN_PATH', 'GRETL_INCLUDE_PATH'])
      if (process.env[k] !== undefined) ENV[k] = process.env[k];
  });
}
