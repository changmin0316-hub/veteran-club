import {prisma} from "@/lib/db";
import {type Settings,rank,withMaster} from "@/lib/role-colors";
import {RoleProvider} from "./RoleNames";
export default async function RoleScope({admin,children,members,colors}:{colors?:Settings;admin:boolean;children:React.ReactNode;members:{id:number;role?:string}[]}){
 const settings=colors??(await prisma.$queryRaw<Settings[]>`SELECT tones,version FROM "RoleColors" WHERE id=1`)[0];
 const ranks=Object.fromEntries(members.map(m=>[m.id,rank(m.role)]));
 return <RoleProvider admin={admin} initial={withMaster(settings)} ranks={ranks}>{children}</RoleProvider>
}
