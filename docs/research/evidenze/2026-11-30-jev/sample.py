"""Prelievo congelato dai due XML ML 20261130, stdlib Python."""
import hashlib
import json
import sys
from pathlib import Path
from xml.etree import ElementTree as ET

OUT = Path(__file__).resolve().parent
SEED = "bolletta-clausole-v1-20261130"
controls = {
    "025767ESVFL01XXXXEEDOMVFLEX1126T", "025767ESVFL01XXXXXXXXEEDOMV1126T",
    "026160ESVML58XX0LTCASAVPLU241126", "042411ESVFL01XX00000000000000166",
}
def digest(value):
    return hashlib.sha256((SEED + "|" + value).encode()).hexdigest()

def text_of(element, path):
    return (element.findtext('/'.join('{*}' + tag for tag in path.split('/'))) or '').strip()

def export(path, supply):
    rows = []
    for node in ET.parse(path).getroot():
        if text_of(node, 'DettaglioOfferta/TIPO_CLIENTE') != '01':
            continue
        code = text_of(node,'IdentificativiOfferta/COD_OFFERTA')
        parts = []
        discounts = {}
        product_nodes = 0
        for section in node:
            tag = section.tag.split('}')[-1]
            if tag not in ('DettaglioOfferta','CondizioniContrattuali','Sconto','ProdottiServiziAggiuntivi','ComponenteImpresa'):
                continue
            if tag == 'ProdottiServiziAggiuntivi':
                product_nodes += 1
            name = text_of(section,'NOME') or text_of(section,'NOME_OFFERTA')
            label = tag
            if tag == 'Sconto':
                label = f'Sconto {len(discounts)+1}'
                discounts[label] = [el.text for el in section.findall('.//{*}CONDIZIONE_APPLICAZIONE')]
            info = [el.text.strip() for el in section.iter() if el.tag.split('}')[-1] in ('DESCRIZIONE','DESCRIZIONE_CONDIZIONE','DETTAGLIO') and el.text and el.text.strip()]
            if info or name:
                parts.append(f'{label} [{name}]: ' + ' | '.join(info))
        rows.append(dict(code=code, supply=supply, name=text_of(node,'DettaglioOfferta/NOME_OFFERTA'), text='\n'.join(parts), structured=dict(discounts=discounts,product_nodes=product_nodes)))
    return rows

if __name__=='__main__':
    chosen = []
    available = {}
    for path,supply in zip(sys.argv[1:], ['luce','gas'],strict=True):
        rows=export(path,supply)
        known=[dict(r,split='controllo') for r in rows if r['code'] in controls]
        chosen.extend(known)
        for has_bonus in (True,False):
            group=[r for r in rows if bool(r['structured']['discounts'])==has_bonus and r['code'] not in controls]
            available[f'{supply}-sconti:{has_bonus}']=len(group)
            chosen.extend(dict(r,split='campione') for r in sorted(group,key=lambda r:digest(r['code']))[:8])
    assert len(chosen)==36 and len({r['code'] for r in chosen})==36
    chosen.sort(key=lambda r:digest('ordine|'+r['code']))
    for i,row in enumerate(chosen,1):
        row['id']=f'R{i:02d}'
    (OUT/'sample.json').write_text(json.dumps(chosen,ensure_ascii=False,indent=2)+'\n')
    (OUT/'blind.txt').write_text('\n\n'.join(r['id']+'\n'+r['text'] for r in chosen))
    print(available)
    print('Caratteri massimi', max(len(r['text']) for r in chosen))
