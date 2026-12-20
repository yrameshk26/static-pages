import {cpSync,mkdirSync,rmSync,copyFileSync} from 'node:fs';
rmSync('dist',{force:true,recursive:true});
mkdirSync('dist',{recursive:true});
cpSync('public','dist',{recursive:true});
cpSync('src','dist/src',{recursive:true});
for(const file of ['index.html','_headers','THIRD-PARTY.md'])copyFileSync(file,'dist/'+file);
