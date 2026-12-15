from urllib.request import urlopen
from functools import lru_cache
from bs4 import BeautifulSoup

@lru_cache(maxsize=1)
def amps():
    with urlopen("https://cdn.line6.com/helix-models/",timeout=15) as r:
        soup=BeautifulSoup(r.read(),"html.parser")
    for table in soup.find_all("table"):
        rows=table.find_all("tr")
        if not rows or "AMP MODELS" not in rows[0].get_text(" ",strip=True).upper():
            continue
        result=[]
        for row in rows[1:]:
            cells=[c.get_text(" ",strip=True) for c in row.find_all("td")]
            if len(cells)>=4:
                result.append(dict(name=cells[0],category=cells[1],based_on=cells[2],version=cells[3]))
        if result:return result
    raise RuntimeError("Official amp catalog could not be parsed")
