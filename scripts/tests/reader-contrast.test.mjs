import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {JSDOM} from 'jsdom';

function luminance(color) {
  const hex = /^#([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(color);
  const rgb = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(color);
  assert.ok(hex || rgb, `Expected an sRGB color, got "${color}"`);
  const channels = hex ? hex.slice(1).map(value => parseInt(value, 16)) : rgb.slice(1).map(Number);
  return channels.reduce((sum, value, index) => {
    const srgb = value / 255;
    const linear = srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
    return sum + linear * [0.2126, 0.7152, 0.0722][index];
  }, 0);
}

function contrast(a, b) {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test('saved words use a distinct green background and share the article text style in both themes', async () => {
  const styles = await Promise.all(['styles.css', 'theme.css', 'reader.css'].map(
    file => readFile(new URL(`../../public/${file}`, import.meta.url), 'utf8'),
  ));
  const dom = new JSDOM(`
    <style>${styles.join('\n')}</style>
    <section class="panel reader-document">
      <article class="reader-article">
        <button class="reader-word" id="ordinary">enemy</button>
        <button class="reader-word reader-collocation reader-highlight reader-selected reader-saved-word" id="saved">stress</button>
      </article>
    </section>
  `);
  const {document, getComputedStyle} = dom.window;
  const articleColors = {light: 'rgb(48, 109, 93)', dark: 'rgb(243, 248, 244)'};
  try {
    for (const [theme, articleColor] of Object.entries(articleColors)) {
      document.documentElement.dataset.theme = theme;
      const article = getComputedStyle(document.querySelector('.reader-article'));
      const ordinary = getComputedStyle(document.querySelector('#ordinary'));
      const saved = getComputedStyle(document.querySelector('#saved'));
      const palette = getComputedStyle(document.documentElement);
      const resolveColor = value => value.replace(/^var\((--[\w-]+)\)$/, (_, name) => palette.getPropertyValue(name).trim());
      assert.equal(article.color, articleColor);
      assert.equal(ordinary.color, articleColor);
      assert.equal(saved.color, articleColor);
      assert.equal(ordinary.backgroundColor, 'rgba(0, 0, 0, 0)');
      const ink = luminance(articleColor);
      const paper = luminance(resolveColor('var(--paper)'));
      const marker = luminance(saved.backgroundColor);
      assert.ok(contrast(marker, paper) >= 1.3, `${theme}: the marker needs to stand out from the page`);
      assert.ok(contrast(ink, paper) >= 4.5, `${theme}: ordinary text needs readable contrast`);
      assert.ok(contrast(ink, marker) >= 4.5, `${theme}: saved text needs readable contrast`);
      assert.equal(saved.fontWeight, ordinary.fontWeight);
      assert.equal(saved.textDecoration, 'none');
      assert.equal(saved.boxShadow, 'none');
    }
  } finally {
    dom.window.close();
  }
});
