import assert from 'node:assert/strict'
import { extractRecipe, parseServings } from '../src/recipe.ts'

const html = `<html><head><title>Lasagne | Blog</title>
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":["Recipe"],"name":"Omas Lasagne &amp; mehr","recipeYield":["4","4 Portionen"],"image":[{"url":"https://img.example/l.jpg"}],
"recipeIngredient":["500 g Hackfleisch, gemischt","1 Zwiebel(n)","2 EL Olivenöl","<b>Salz</b> und Pfeffer"]}]}</script></head><body></body></html>`
const r = extractRecipe(html)
assert.equal(r.title, 'Omas Lasagne & mehr')
assert.equal(r.servings, 4)
assert.deepEqual(r.ingredients, ['500 g Hackfleisch, gemischt', '1 Zwiebel(n)', '2 EL Olivenöl', 'Salz und Pfeffer'])
assert.equal(r.image, 'https://img.example/l.jpg')
const t = extractRecipe('<html><title>Nix</title><body><p>200 g Mehl</p><script>x</script><li>2 Eier</li></body></html>')
assert.equal(t.ingredients.length, 0)
assert.match(t.text!, /200 g Mehl\n.*2 Eier/s)
assert.equal(parseServings('Für 6 Personen'), 6)
console.log('recipe ok')
