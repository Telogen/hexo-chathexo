'use strict';

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'chathexo.js'), 'utf8');

test('聊天界面不再加载或渲染模型选择功能', () => {
  assert.doesNotMatch(source, /loadModels|chathexo-model-toggle|chathexo-model-selector|chathexo-current-model/);
  assert.doesNotMatch(source, /replace\(\/\\\/chat\$\/, '\/models'\)/);
});

test('发送聊天请求时不提交 model 字段', () => {
  assert.doesNotMatch(source, /model:\s*currentModel/);
  assert.match(source, /thread_id:\s*threadId/);
});
