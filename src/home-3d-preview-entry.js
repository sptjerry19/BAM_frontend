import { createApp } from "vue"
import App from "./App.vue"
import router from "./router"
import UserApp from "./components/user/UserApp.vue"
import Home3dPreview from "./Home3dPreview.vue"
import "./assets/main.css"
import { useTheme } from "./composables/useTheme"
import { useLocale } from "./composables/useLocale"
import { trackSpotlight } from "./utils/spotlight"
useTheme(); useLocale(); trackSpotlight();
router.addRoute({path:"/home-3d-preview.html",component:UserApp,children:[{path:"",name:"home-3d-preview",component:Home3dPreview,meta:{fullBleed:true,title:"JBAM 3D Prototype"}}]});
createApp(App).use(router).mount("#app")
