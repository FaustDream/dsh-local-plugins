import { clientBundle } from './scripts/clientBundle.ts'

// 纯客户端装饰插件：node 半只有一个插件身份文件，client 半打包成 closure-factory。
// face-undefined（不传 DSH_BUILD_FACE）一次产出两半。
export default clientBundle('dsh-ui-composer-rainbow', ['src/index.ts'], {
  lib: { dts: false },
})
