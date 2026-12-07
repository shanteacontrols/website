'use strict';

const ts = require('typescript');
const postcss = require('postcss');
const { importSelect, compileThemeRules } = require('./import-select');

// Map the explorer's physical controls to the corresponding configurator blocks.
const blocks = {
  'basic-input': ['button', 'BasicInputIcon'],
  'basic-output': ['led', 'BasicOutputIcon'],
  encoder: ['encoder', 'EncoderIcon'],
  analog: ['pot', 'AnalogIcon'],
  touchscreen: ['touch', 'TouchscreenIcon'],
  strips: ['strip', 'StripIcon'],
  i2c: ['proximity', 'I2CIcon']
};

function sourceTree(file, text) {
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  if (tree.parseDiagnostics.length) throw new Error('Cannot parse ' + file + ': ' + tree.parseDiagnostics[0].messageText);
  return tree;
}

function property(object, name) {
  return object.properties.find(p => p.name?.text === name)?.initializer;
}

function stringValue(node, context) {
  if (!node || !ts.isStringLiteralLike(node)) throw new Error('Expected literal text for ' + context);
  return node.text;
}

function visitObjects(node, visit) {
  if (ts.isObjectLiteralExpression(node)) visit(node);
  ts.forEachChild(node, child => visitObjects(child, visit));
}

// Read metadata without evaluating Vue imports, visibility callbacks or device-dependent getters.
function parseFields(file, source) {
  const fields = {};
  visitObjects(sourceTree(file, source), object => {
    const component = property(object, 'component');
    const keyNode = property(object, 'key');
    if (!keyNode || !component) return;
    const key = stringValue(keyNode, file);
    const context = file + ' / ' + key;
    const field = { label: stringValue(property(object, 'label'), context) };
    switch (component.getText()) {
      case 'FormInputComponent.Toggle': field.toggle = true; break;
      case 'FormInputComponent.Select': {
        const options = property(object, 'options');
        if (!options || !ts.isArrayLiteralExpression(options)) throw new Error('Expected choices for ' + context);
        field.options = options.elements.map(option => stringValue(property(option, 'text'), context));
        break;
      }
      case 'FormInputComponent.Input':
        for (const limit of ['min', 'max']) {
          const value = property(object, limit);
          if (!value) continue;
          if (!ts.isNumericLiteral(value)) throw new Error('Expected numeric ' + limit + ' for ' + context);
          field[limit] = Number(value.text);
        }
        break;
      default: throw new Error('Unknown control in ' + context + ': ' + component.getText());
    }
    if (fields[key]) throw new Error('Duplicate field in ' + context);
    fields[key] = field;
  });
  if (!Object.keys(fields).length) throw new Error('No configurator fields in ' + file);
  return fields;
}

function themeColors(source) {
  let colors;
  visitObjects(sourceTree('tailwind.config.js', source), object => {
    if (property(object, 'accent') && property(object, 'surface')) colors = object;
  });
  if (!colors) throw new Error('OpenDeckUI theme colors missing');
  return colorValues(colors);
}

function colorValues(object) {
  const values = {};
  for (const entry of object.properties.filter(ts.isPropertyAssignment)) {
    const node = entry.initializer;
    values[entry.name.text] = ts.isObjectLiteralExpression(node) ? colorValues(node) : stringValue(node, entry.name.text);
  }
  return values;
}

function parseTheme(colors) {
  const tokens = {
    'site-accent': colors.accent,
    'configurator-surface': colors.surface,
    'configurator-surface-dark': colors.gray[900],
    'configurator-foreground': colors.foreground,
    'configurator-border': colors.gray[700],
    'configurator-muted': colors.gray[400]
  };
  return '// Imported from OpenDeckUI/tailwind.config.js.\n' + Object.entries(tokens).map(([name,value]) => {
    if (!/^#[a-f0-9]{6}$/i.test(value)) throw new Error('Invalid theme color ' + name);
    return '$' + name + ': ' + value + ';';
  }).join('\n') + '\n';
}

async function importGridButtons(ui, colors, output) {
  const css = postcss.root();
  const theme = 'src/themes/dark/';
  const buttons = postcss.parse(ui.text(theme + 'elements/button.css'));
  const base = buttons.nodes.find(rule => rule.selector === '.btn');
  const grid = postcss.parse(ui.text(theme + 'components/device-grid.css'));
  const tiles = grid.nodes.filter(rule => rule.type === 'rule' &&
    rule.selectors.every(selector => selector.startsWith('.device-grid .btn')));
  const template = ui.text('src/definitions/device/DeviceGrid.vue');
  const indexLabel = template.match(/<span class="([^"]+)">\s*{{\s*index\s*}}/);
  if (!base || !tiles.length || !indexLabel) throw new Error('OpenDeckUI grid button styles missing');
  css.append(base.clone(), ...tiles.map(rule => rule.clone()));
  css.append('.device-grid .component-index { @apply ' + indexLabel[1] + '; }');
  output.set('_scss/shared/_grid-buttons.scss', '// Imported from OpenDeckUI DeviceGrid and its dark theme.\n' +
    await compileThemeRules(css, colors) + '\n');
}

async function importUI(ui, output) {
  const fields = {};
  const icons = ['<!-- OpenDeckUI block icons, Apache-2.0. See images/bergamot/LICENSE.txt. -->'];
  const dir = 'src/definitions/block/';
  for (const [block, [id, icon]] of Object.entries(blocks)) {
    const file = dir + block + '/' + block + '.ts';
    fields[block] = parseFields(file, ui.text(file));
    const component = ui.text(dir + block + '/' + icon + '.vue');
    const svg = component.match(/<template>\s*(<svg\b[\s\S]*?<\/svg>)\s*<\/template>/);
    if (!svg) throw new Error('Missing SVG template in ' + icon);
    icons.push('<template data-icon="' + id + '">' + svg[1] + '</template>');
  }
  const shared = dir + 'output-midi-sections.ts';
  fields['output-midi'] = parseFields(shared, ui.text(shared));
  output.json('_data/signal_fields.json', fields);
  output.set('_includes/signal_icons.html', icons.join('\n') + '\n');
  const colors = themeColors(ui.text('tailwind.config.js'));
  output.set('_scss/shared/_colors.scss', parseTheme(colors));
  const app = postcss.parse(ui.text('src/themes/dark/components/app.css')).nodes
    .find(rule => rule.type === 'rule' && rule.selectors.includes('body'));
  const font = prop => app && app.nodes.find(decl => decl.prop === prop);
  const stylesheet = ui.text('index.html').match(/<link\b[^>]*\bhref="(https:\/\/fonts\.googleapis\.com\/[^"]+)"/);
  if (!font('font-family') || !font('font-size') || !stylesheet) throw new Error('OpenDeckUI app typography missing');
  output.set('_scss/shared/_typography.scss', '// Imported from the OpenDeckUI app theme.\n' +
    '$configurator-font: ' + font('font-family').value + ';\n' +
    '$configurator-font-size: ' + font('font-size').value + ';\n');
  output.json('_data/configurator_font.json', { stylesheet: stylesheet[1] });
  await importSelect(ui, colors, output);
  await importGridButtons(ui, colors, output);
}

module.exports = { importUI, parseFields };
