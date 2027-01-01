"""Builds the five emails in the approved MailerLite template (7 Dec 2026 identity). Copy is verbatim from the handover."""
import html, json, os
BOOK='https://stan.store/Yourmindstory/p/the-bare-minimum'; CHECK='https://yourmindstory.co.uk/relationship-health-check/'
TITLE='The Bare Minimum: The Five Non-Negotiables a Woman Needs to Stay Healthy in Love'
P='<p style="margin:0 0 18px">'
def e(t): return html.escape(t,quote=False).replace("'","&#x27;")
def utm(k): return f'utm_source=mailerlite&amp;utm_medium=email&amp;utm_campaign=bare_minimum_2027&amp;utm_content={k}'
def check(k): return f'{CHECK}?{utm(k+"_check")}&amp;h={{$yms_hc_rid}}'
def book(k): return f'{BOOK}?{utm(k+"_book")}'
def p(t): return P+e(t)+'</p>'
def btn(t,u): return f'<p style="margin:0 0 24px"><a href="{u}" style="display:inline-block;background:#111827;color:#ffffff;padding:15px 22px;text-decoration:none;font-weight:bold;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.65">{e(t)}</a></p>'
def launch(k): return [p('Hi love,'),p("It's a new year. It's 2027, and wouldn't it be nice to be in love and have peace of mind?"),
 p("To go about your day without wondering where you stand with someone. To express how you feel without overthinking whether you've said too much. To go to bed without replaying conversations in your head."),
 p("Being in love shouldn't come at the expense of your health."),
 p('And this year, I want you to give your own wellbeing as much attention as you give the people you love.'),
 P+'I wrote my book, <a href="'+book(k)+'" style="color:#0645AD;text-decoration:underline">'+e(TITLE)+'</a>, to help you understand what you need to protect your peace of mind in a relationship.</p>',
 p("To help you get started, I've created a free Relationship Health Check."),p('In just a few minutes, you can:'),
 '<ul style="margin:0 0 18px;padding:0 0 0 22px">'+''.join('<li style="margin:0 0 10px">'+e(x)+'</li>' for x in ['Check whether the five non-negotiables are present in your relationship.',"Recognise what you need without questioning whether you're asking for too much.",'Create a personal commitment to yourself that you can save on your phone and come back to whenever you need it.'])+'</ul>',
 p("Whether you're in a relationship, dating or reflecting on a previous relationship, this is for you."),btn('Take your free Relationship Health Check',check(k)),p('You deserve to experience love without losing your peace.')]
E={
'a':('launch_a','When an avoidant loves you','What happens to your health?',launch('launch_a')),
'b':('launch_b','How healthy is your relationship making you?','Five things you should never have to go without.',launch('launch_b')),
'2a':('email_2a','Be honest, have you done this too?','Just to keep the peace.',[p('Hi love,'),p('Have you ever rehearsed a conversation in your head because you were worried about how someone might react?'),
  p("Or decided not to bring something up because you didn't want to ruin a perfectly good evening?"),p('Sometimes, in trying to keep the peace in our relationships, we end up sacrificing our own.'),
  p("That's why I've created a free Relationship Health Check."),p("Take a few minutes today to think about how you're doing and whether you're getting what you need to stay healthy in love."),btn('Take your free Relationship Health Check',check('email_2a'))]),
'2b':('email_2b','Are you really asking for too much?','Or have you become used to receiving too little?',[p('Hi love,'),p('Consistency. Emotional presence. Emotional safety. Repair. Reliability.'),p('Imagine experiencing all five in a relationship.'),
  p('How much less time would you spend overthinking? How much more energy would you have for the rest of your life?'),p("You shouldn't have to spend so much of your time trying to feel secure in love."),
  p('When I asked Jan what her biggest takeaway was after reading The Bare Minimum, she told me:'),p('“Your book just validated boundaries that I did not have.”'),
  p("That's why I wrote this book. To help you recognise what you need, understand why it matters and stop negotiating with yourself over the very things that help you stay well."),btn('Read The Bare Minimum | £4.99',book('email_2b'))]),
'3':('email_3','You can love someone and still choose yourself',"Loving someone shouldn't mean losing yourself.",[p('Hi love,'),p('I want you to have peace of mind.'),p('I want you to enjoy your relationships, sleep well, enjoy your own life and feel comfortable being yourself.'),
  p("And when something doesn't feel right, I want you to trust yourself enough to pay attention to it."),p("That's why I wrote "+TITLE+'.'),p("If you're making a commitment to your own wellbeing this year, let this be part of it."),btn('Get The Bare Minimum | £4.99',book('email_3'))]),
}
def page(k):
    _,s,pre,b=E[k]; pad='&#847;&zwnj;&nbsp;'*60
    return ('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+e(s)+'</title></head><body style="margin:0;padding:0;background:#ffffff">'
    '<div style="display:none;max-height:0;overflow:hidden">'+e(pre)+pad+'</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff"><tr><td align="center" style="padding:8px 16px 32px">'
    '<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:auto;color:#111827;font-size:16px;line-height:1.65;text-align:left"><div style="border-bottom:1px solid #e7e8e6;padding:18px 0;margin-bottom:26px"><div style="font-weight:700;letter-spacing:3px;font-size:13px">YOUR MIND STORY</div><div style="font-family:Georgia,serif;color:#9b7a45;font-size:15px">Break the cycle. Take your life back.</div></div>'
    +''.join(b)+P+'Onye &#x1F49C;<br>yourmindstory.co.uk<br>Cognitive Behavioural Hypnotherapy<br>Federation of Holistic Therapists</p>'
    '<p style="margin:32px 0 0;padding-top:16px;border-top:1px solid #e7e8e6;font-size:13px;line-height:1.6;color:#4b5563">If I&#x27;m no longer giving you what you need, you don&#x27;t have to hold on to me either. <a href="{$unsubscribe}" style="color:#0645AD;text-decoration:underline">Unsubscribe</a>. No hard feelings.</p></div></td></tr></table></body></html>')
if __name__=='__main__':
    import hashlib
    d=os.path.join(os.path.dirname(os.path.abspath(__file__)),'emails'); os.makedirs(d,exist_ok=True)
    for k in E:
        f=os.path.join(d,E[k][0]+'.html'); open(f,'w').write(page(k)); b=open(f,'rb').read(); print(k,len(b),f'sha256:{hashlib.sha256(b).hexdigest()}:{f}')
    json.dump({k:{'file':E[k][0],'subject':E[k][1],'preview':E[k][2]} for k in E},open(os.path.join(d,'index.json'),'w'),ensure_ascii=False,indent=1)
