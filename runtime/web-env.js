// --pre-js for the web console module (E8). gretl's share tree and plugin data are preloaded at
// their installed locations under the compiled-in prefix /gretl, so GRETL_HOME is not needed.
// The user's files live in gretl's working directory, /home/user/gretl (upload/download there).
Module.preRun = [].concat(Module.preRun || [], () => {
  ENV.HOME = '/home/user';
  ENV.GRETL_WORKDIR = '/home/user/gretl/';
  FS.mkdirTree('/home/user/gretl');
});
