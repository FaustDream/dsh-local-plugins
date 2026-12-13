// src/index.ts
/**
* dsh-ui-composer-rainbow bundle 入口（node face）。
*
* 本插件是纯客户端装饰：所有工作都在 client 半（浏览器注入样式表、注入旋转图层、
* 镜像会话状态）完成。宿主半只需要一个合法的 Cordis 插件身份，供 profile 加载，
* 不注册任何服务、不占用任何槽位、不读取会话内容。
* @module dsh-ui-composer-rainbow
*/
/** Cordis 插件名（与 package.json 的 name / cordis.patch.yml 一致）。 */
const name = "dsh-ui-composer-rainbow";
export { name };
