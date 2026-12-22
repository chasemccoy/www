import { it, expect } from "vitest";
import { createMarkdownProcessor } from "@astrojs/markdown-remark";
import remarkHighlight from "./remark-highlight.js";
import rehypeFigure from "./rehype-figure.js";

// The blog's own pipeline (GFM and SmartyPants included), as astro.config.ts sets it up.
const processor = await createMarkdownProcessor({
  syntaxHighlight: false,
  remarkPlugins: [remarkHighlight],
  rehypePlugins: [rehypeFigure],
  remarkRehype: { allowDangerousHtml: true },
});

async function render(markdown: string): Promise<string> {
  return (await processor.render(markdown)).code;
}

it("makes a mark of what's between two equals signs on each side", async () => {
  expect(await render("Some ==highlighted== words.")).toBe(
    "<p>Some <mark>highlighted</mark> words.</p>",
  );
  expect(await render("==All of it==")).toBe("<p><mark>All of it</mark></p>");
});

it("keeps the formatting inside and around it", async () => {
  expect(await render("==**bold**, _italic_ and [a link](https://chsmc.org)==")).toBe(
    '<p><mark><strong>bold</strong>, <em>italic</em> and <a href="https://chsmc.org">a link</a></mark></p>',
  );
  expect(await render("**==bold==** and ~~==struck==~~")).toBe(
    "<p><strong><mark>bold</mark></strong> and <del><mark>struck</mark></del></p>",
  );
});

it("opens before a word and closes after one, as ~~ does", async () => {
  expect(await render("a == b == c")).toBe("<p>a == b == c</p>");
  expect(await render("x==y")).toBe("<p>x==y</p>");
  expect(await render("==not closed")).toBe("<p>==not closed</p>");
});

it("takes exactly two", async () => {
  expect(await render("=one=")).toBe("<p>=one=</p>");
  expect(await render("===three===")).toBe("<p>===three===</p>");
});

it("leaves escaped equals signs and code as they are", async () => {
  expect(await render("\\=\\=plain\\=\\=")).toBe("<p>==plain==</p>");
  expect(await render("`==code==`")).toBe("<p><code>==code==</code></p>");
  expect(await render("```\na ==b== c\n```")).toBe("<pre><code>a ==b== c\n</code></pre>");
});

it("leaves the posts' <mark> as it was", async () => {
  expect(await render("Some <mark>marked</mark> words.")).toBe(
    "<p>Some <mark>marked</mark> words.</p>",
  );
});

it("highlights in a caption", async () => {
  expect(await render('![A dog](/dog.jpg "A ==very== good dog")')).toBe(
    '<figure><img src="/dog.jpg" alt="A dog"><figcaption>A <mark>very</mark> good dog</figcaption></figure>',
  );
});
