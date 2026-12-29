import { assert, suite, test, withTempDir } from '../../lib/testy.js';
import { execFileSync } from 'node:child_process';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';

import { Configuration } from '../../lib/config/configuration.js';
import { FailFast } from '../../lib/config/fail_fast.js';
import { InvalidConfigurationError } from '../../lib/errors.js';

suite('Configuration parameters', () => {
  const emptyOptions = {};
  const defaultConfiguration = {
    directory: 'some_dir',
    filter: '.*_test.js$',
    language: 'de',
    failFast: false,
    randomOrder: true,
    timeoutMs: 1000,
  };
  const configuration = new Configuration(emptyOptions, defaultConfiguration);

  test('there is a default directory', () => {
    assert.areEqual(configuration.directory(), 'some_dir');
  });

  test('the default files filter exists and it is a regex', () => {
    assert.areEqual(configuration.filter(), /.*_test.js$/);
  });

  test('there is a default language', () => {
    assert.areEqual(configuration.language(), 'de');
  });

  test('there is a default fail fast setting', () => {
    assert.areEqual(configuration.failFastMode(), FailFast.default());
  });

  test('there is a default random order setting', () => {
    assert.areEqual(configuration.randomOrder(), true);
  });

  test('there is a default timeout in milliseconds setting', () => {
    assert.areEqual(configuration.timeoutMs(), 1000);
  });

  test('user preference has higher precedence than defaults', () => {
    const userOptions = { directory: 'test_files_here' };
    const userCustomizedConfiguration = new Configuration(userOptions, defaultConfiguration);
    assert.areEqual(userCustomizedConfiguration.directory(), 'test_files_here');
  });

  test('there is an error when failFast option is not a boolean', () => {
    const userOptions = { failFast: 'I AM AN INVALID VALUE' };
    const userCustomizedConfiguration = new Configuration(userOptions, defaultConfiguration);
    assert.that(() => userCustomizedConfiguration.failFastMode())
      .raises(new InvalidConfigurationError('Expected a boolean value for failFast configuration, got: I AM AN INVALID VALUE'));
  });

  test('output defaults to console when only the default config provides it', () => {
    const defaultOutputConfiguration = new Configuration({}, { output: 'console' });
    assert.areEqual(defaultOutputConfiguration.output(), 'console');
  });

  test('user configuration for output overrides the default', () => {
    const userOutputConfiguration = new Configuration({ output: 'tap' }, { output: 'console' });
    assert.areEqual(userOutputConfiguration.output(), 'tap');
  });

  test('can send a configuration and values not present will default to default configuration', () => {
    const userCustomizedConfiguration = Configuration.withConfiguration({ language: 'es', failFast: true });
    assert.areEqual(userCustomizedConfiguration.language(), 'es');
    assert.areEqual(userCustomizedConfiguration.failFastMode(), FailFast.default());
  });
});

suite('Configuration file selection', () => {
  const cliPath = fileURLToPath(new URL('../../bin/testy_cli.js', import.meta.url));
  const testyUrl = new URL('../../lib/testy.js', import.meta.url).href;
  const example = `import { suite, test, assert } from '${testyUrl}';\nsuite('s', () => { test('example', () => assert.that(1).isEqualTo(1)); });\n`;

  test('running a single file falls back to the default configuration', () => withTempDir(tempDir => {
    tempDir.writeFile('some_test.js', example);
    const output = execFileSync(process.execPath, [cliPath, 'some_test.js'], { cwd: tempDir.path(), encoding: 'utf8' });
    assert.that(output).matches(/1 passed/);
  }));

  test('runs explicit tests with a custom file instead of .testyrc.json', () => withTempDir(tempDir => {
    tempDir.writeFile('.testyrc.json', '{"filter":"never-match","output":"json"}');
    tempDir.writeFile('my config/testy.json', '{"output":"tap"}');
    tempDir.writeFile('example_test.js', example);
    const output = execFileSync(process.execPath, [cliPath, '--config', 'my config/testy.json', 'example_test.js'], {
      cwd: tempDir.path(),
      encoding: 'utf8',
    });
    assert.that(output).matches(/^ok 1 - example$/mu);
  }));

  test('command line options override values from the selected file', () => withTempDir(tempDir => {
    const path = tempDir.writeFile('testy.json', '{"language":"it","output":"json"}');
    const selected = Configuration.withConfiguration({ output: 'tap' }, path);
    assert.areEqual(selected.language(), 'it');
    assert.areEqual(selected.output(), 'tap');
  }));

  test('reports missing and malformed explicit configuration files', () => withTempDir(tempDir => {
    const missing = tempDir.pathTo('missing.json');
    const malformed = tempDir.writeFile('malformed.json', '{');
    assert.that(() => Configuration.withConfiguration({}, missing)).raises(/missing\.json/);
    assert.that(() => Configuration.withConfiguration({}, malformed)).raises(/malformed\.json/);
  }));
});
