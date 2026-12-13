import { expect, test } from 'claude-code/testing'

const REPLY = { plugin: 'jarvis', surface: 'desktop', component: 'AssistantMessage' } as const

test('full look draws a reply as nothing', async $ => {
  const ui = await $.ui.mount({ ...REPLY, props: { text: 'hello there', isFirstOfReply: true } })
  expect(await ui.find({ type: 'Text' })).toBeUndefined()
  await ui.unmount()
})

