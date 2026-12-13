/**
 * dsh-ui-composer-rainbow bundle 入口（node face）。
 *
 * 本插件是纯客户端装饰：所有工作都在 client 半（浏览器注入样式表、注入旋转图层、
 * 镜像会话状态）完成。宿主半只需要一个合法的 Cordis 插件身份，供 profile 加载，
 * 不注册任何服务、不占用任何槽位、不读取会话内容。
 *
 * 按 DSH 生态惯例，宿主半必须同时导出 name 与 apply——缺少 apply 会让 Cordis
 * 条目激活失败（"failed to import"）。apply 保持为空、绝不抛错。
 * @module dsh-ui-composer-rainbow
 */

/** Cordis 插件名（与 package.json 的 name / cordis.patch.yml 一致）。 */
export const name = 'dsh-ui-composer-rainbow'

/**
 * 宿主半入口：空实现，仅用于让本包成为 cordis 树上的合法一行。
 * 客户端 bundle 由 dsh.client 声明、经宿主 Loader 扫出并注入浏览器。
 */
export function apply(_ctx: unknown): void {
  // 无宿主侧逻辑：不注册服务、不占槽位、不读取会话内容。
}
