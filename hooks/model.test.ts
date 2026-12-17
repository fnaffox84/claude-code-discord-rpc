import { prettyModel } from './register'
const eq = (a: string, b: string) => { if (a !== b) throw new Error(`${a} != ${b}`) }
eq(prettyModel('claude-opus-5-5'), 'Opus 5.5')
eq(prettyModel('claude-sonnet-5-5[1m]'), 'Sonnet 5.5')
eq(prettyModel('claude-fable-5-2'), 'Fable 5.2')
