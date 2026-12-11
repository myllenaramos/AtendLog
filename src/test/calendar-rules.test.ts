import { readFileSync } from 'node:fs';
import { describe, expect, it, beforeEach } from 'vitest';
const source=readFileSync('public/atendlog-rules.js','utf8');
beforeEach(()=>window.eval(source));
const check=(expression:string)=>window.eval(`AtendLogRules.${expression}`);
describe('Regras de docas e privacidade',()=>{
 it('rejeita nomes repetidos independentemente de espaços e maiúsculas',()=>expect(check(`sameName(' Doca 01 ','DOCA 01')`)).toBe(true));
 it('aceita doca ativa da mesma operação',()=>expect(check(`compatible({active:true,op:'Recebimento'},'Recebimento','Truck')`)).toBe(true));
 it('aceita Ambos para as duas operações',()=>{for(const op of ['Recebimento','Expedição'])expect(check(`compatible({active:true,op:'Ambos'},'${op}','Truck')`)).toBe(true)});
 it('rejeita doca inativa ou de outra operação',()=>{expect(check(`compatible({active:false,op:'Ambos'},'Recebimento','')`)).toBe(false);expect(check(`compatible({active:true,op:'Expedição'},'Recebimento','')`)).toBe(false)});
 it('preserva restrições de veículo',()=>expect(check(`compatible({active:true,op:'Ambos',vehicles:['Truck']},'Recebimento','Van')`)).toBe(false));
 it('bloqueia a mesma doca ocupada mas permite horário seguinte',()=>{const b=`[{id:'a',dock:'Doca 01',date:'2026-12-11',start:'08:00',end:'09:00'}]`;expect(check(`occupied(${b},'Doca 01','2026-12-11','08:00','09:00','')`)).toBe(true);expect(check(`occupied(${b},'Doca 01','2026-12-11','09:00','10:00','')`)).toBe(false)});
 it('cancelamento libera a doca sem remover o registro',()=>expect(check(`occupied([{id:'a',dock:'Doca 01',date:'2026-12-11',start:'08:00',end:'09:00',status:'Cancelado'}],'Doca 01','2026-12-11','08:00','09:00','')`)).toBe(false));
 it('transportador só consulta detalhes próprios',()=>{expect(check(`canRead('transporter',{mine:true})`)).toBe(true);expect(check(`canRead('transporter',{})`)).toBe(false);expect(check(`canRead('admin',{})`)).toBe(true)});
});
