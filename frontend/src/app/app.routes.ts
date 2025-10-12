import { Routes } from '@angular/router';
import { Starter } from './starter/starter';
import { Retro } from './retro/retro';

export const routes: Routes = [
    {
        path: "",
        pathMatch: "full",
        component: Starter
    },
    {
        path: "retro/:extId",
        pathMatch: "full",
        component: Retro
    }
];
