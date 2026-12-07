'use strict';

const path = require('node:path');
const { parse, compileScript, compileTemplate } = require('@vue/compiler-sfc');
const esbuild = require('esbuild');
const postcss = require('postcss');
const tailwind = require('tailwindcss');

async function importSelect(ui, colors, output) {
  const filename = 'src/components/form/FormSelect.vue';
  const { descriptor, errors } = parse(ui.text(filename), { filename });
  if (errors.length) throw new Error(filename + ': ' + errors.join('\n'));
  const id = 'od-form-select';
  const script = compileScript(descriptor, { id, genDefaultAs: 'FormSelect' });
  const template = compileTemplate({ id, filename, source: descriptor.template.content });
  if (template.errors.length) throw new Error(filename + ': ' + template.errors.join('\n'));
  const bundle = await esbuild.build({
    stdin: {
      contents: [script.content, template.code, 'FormSelect.render = render;',
        "import { h, render as renderComponent } from 'vue';",
        `export function mount(host, props, key) {
          function labelButton(vnode) {
            const button = vnode.el.querySelector('button');
            button.id = 'od-setting-' + key;
            button.dataset.setting = key;
            button.setAttribute('aria-haspopup', 'listbox');
          }
          renderComponent(h(FormSelect, { ...props, onVnodeMounted: labelButton, onVnodeUpdated: labelButton }), host);
        }
        export function unmount(host) { renderComponent(null, host); }`
      ].join('\n'),
      resolveDir: path.resolve(__dirname, '../OpenDeckUI/src/components/form'), sourcefile: filename, loader: 'ts'
    },
    bundle: true, write: false, format: 'iife', globalName: 'OpenDeckUISelect', target: 'es2017', minify: true,
    alias: { vue: require.resolve('vue/dist/vue.runtime.esm-bundler.js') },
    define: { 'process.env.NODE_ENV': '"production"', __VUE_OPTIONS_API__: 'true',
      __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false' }
  });
  output.set('js/generated/form-select.js', bundle.outputFiles[0].contents);

  const styles = postcss.parse(ui.text('src/themes/dark/elements/form-field.css'));
  const rules = styles.nodes.filter(rule => rule.type === 'rule' && rule.selector.includes('.form-select-'));
  if (!rules.length) throw new Error('OpenDeckUI custom select styles missing');
  const componentCSS = postcss.root();
  for (const rule of rules) componentCSS.append(rule.clone());
  // Compile the Tailwind utilities on the component's root without shipping site-wide utilities or preflight.
  const rootClass = descriptor.template.content.match(/\bclass="(form-select-custom[^"]*)"/);
  if (!rootClass) throw new Error('OpenDeckUI custom select root missing');
  const utilities = rootClass[1].split(/\s+/).slice(1);
  if (utilities.length) componentCSS.append('.form-select-custom { @apply ' + utilities.join(' ') + '; }');
  componentCSS.prepend('.form-select-button, .form-select-options { border-style: solid; }');
  output.set('_scss/shared/_form-select.scss', '// Imported from OpenDeckUI FormSelect and its dark theme.\n' +
    await compileThemeRules(componentCSS, colors) + '\n');
}

async function compileThemeRules(rules, colors) {
  const result = await postcss([tailwind({ future: { removeDeprecatedGapUtilities: true }, purge: false, theme: { extend: { colors } } })])
    .process(rules, { from: undefined });
  return result.css;
}

module.exports = { importSelect, compileThemeRules };
