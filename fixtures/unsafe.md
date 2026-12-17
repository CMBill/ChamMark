# 不安全输入示例

普通段落，包含 `行内代码`。

<script>window.__x = 1;</script>

<iframe src="https://example.com/"></iframe>

<video src="https://example.com/movie.mp4" controls>视频</video>

<div style="color: red; background: yellow">带有 style 属性的块应当保留文字但去掉属性。</div>

<p onclick="window.__x = 4" style="font-size: 40px">带事件属性和 style 的段落</p>

<img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==" onerror="window.__x = 2" alt="内联图">

[恶意 javascript 链接](javascript:alert(1))

<a href="javascript:window.__x=3">原始 HTML 恶意链接</a>

<a>没有 href 的链接</a>

[协议相对链接](//example.com/x)

[不存在的相对路径](../../outside.md)

<svg onload="window.__x = 5"><circle r="10" /></svg>
