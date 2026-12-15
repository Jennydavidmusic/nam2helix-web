import secrets, hashlib, base64, urllib.parse, urllib.request, json
BASE="https://www.tone3000.com/api/v1"
def begin(client_id,redirect_uri):
    verifier=secrets.token_urlsafe(48)
    state=secrets.token_urlsafe(32)
    challenge=base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    params=dict(client_id=client_id,redirect_uri=redirect_uri,response_type="code",code_challenge=challenge,code_challenge_method="S256",state=state,prompt="select_tone",format="nam",gears="amp_amp-cab",preview="true")
    return BASE+"/oauth/authorize?"+urllib.parse.urlencode(params),verifier,state

def exchange(client_id,redirect_uri,code,verifier,expected_state,returned_state):
    if not secrets.compare_digest(expected_state,returned_state):raise ValueError("OAuth state mismatch")
    data=urllib.parse.urlencode(dict(grant_type="authorization_code",client_id=client_id,redirect_uri=redirect_uri,code=code,code_verifier=verifier)).encode()
    with urllib.request.urlopen(urllib.request.Request(BASE+"/oauth/token",data=data),timeout=20) as r:return json.load(r)

def model(token,model_id):
    url=BASE+"/models/"+str(int(model_id))
    with urllib.request.urlopen(urllib.request.Request(url,headers={"Authorization":"Bearer "+token}),timeout=20) as r:return json.load(r)
