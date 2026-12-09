import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const shell=read('components/AppShell.tsx'),header=read('components/ProfileWorkspaceHeader.tsx'),profile=read('app/profile/page.tsx'),fit=read('app/fit-profile/page.tsx'),quick=read('app/recruiting-quickfill/page.tsx');
for(const [key,href,label] of [['profile','/profile','Athlete Profile'],['fit','/fit-profile','School Fit'],['quickfill','/recruiting-quickfill','Recruiting QuickFill']])assert.ok(header.includes("id:'"+key+"',href:'"+href+"',label:'"+label+"'"));
assert.ok(profile.includes('<ProfileWorkspaceHeader active="profile"')&&profile.includes('Set Up Your Profile'));
assert.ok(fit.includes('<ProfileWorkspaceHeader active="fit"')&&fit.includes('rr-profile-draft:')&&fit.includes('Save My Preferences'));
assert.ok(quick.includes('<ProfileWorkspaceHeader active="quickfill"')&&quick.includes('return companion?body:<AppShell>')&&quick.includes("get('school')"));
const nav=shell.slice(shell.indexOf('const athleteCore='),shell.indexOf('const parentNav:'));
assert.match(nav,/Home.*My Profile.*Find Schools.*Connections.*Game Plan.*Recruiting Email/s);
assert.match(nav,/Calendar.*Journey.*Messages.*Support Team/s);
assert.doesNotMatch(nav,/Recruiting QuickFill/);
assert.ok(shell.includes("['/profile','/fit-profile','/recruiting-quickfill'].includes(path)"));
assert.ok(read('app/discover/page.tsx').includes('Edit School Fit'));
assert.ok(read('components/AthleteEmailWorkspace.tsx').includes('title="Recruiting Email"'));
assert.ok(read('app/colleges/[id]/page.tsx').includes('/recruiting-quickfill?school='));
console.log('Athlete Profile workspace: tabs, sidebar, legacy routes, onboarding and QuickFill companion contracts passed.');

const detailFields=read('components/QuestionnaireDetailsFields.tsx');
for(const group of ['Academics','Athletic','Links & eligibility'])assert.ok(profile.includes('group="'+group+'"'));
for(const key of ['profile-essentials','academic-information','athletic-information','recruiting-contacts','high-school-team','questionnaire-details'])assert.ok(profile.includes('id="'+key+'"'));
assert.ok(profile.includes('First name *')&&profile.includes('Last name *')&&!profile.includes('Name for questionnaires')&&!profile.includes('Full name *')&&!profile.includes('Use profile name'));
assert.ok(profile.includes('athlete_questionnaire_details')&&profile.includes('detailPayload({...nextDetails,weighted_gpa:"",unweighted_gpa:""})')&&detailFields.includes('f.group===group'));
assert.ok(profile.includes('sticky bottom-3')&&!profile.includes('War Room'));
assert.ok(fit.includes('!editing?')&&fit.includes('setEditing(false)')&&fit.includes('saved.current')&&fit.includes('learned.length>0&&')&&fit.includes('Suggested Preference Updates'));
for(const k of ['religious_affiliation_preferences','competition_preferences','city_access_preferences','school_types','weather_preferences','campus_experience'])assert.ok(fit.includes('fit.'+k+'.join'));
assert.ok(quick.includes('Open QuickFill Companion')&&quick.includes('Show unanswered fields only')&&quick.includes('copy(field.value,key)')&&!quick.includes('>Missing</span>'));
assert.ok(header.includes('sticky top-0')&&header.includes('beforeunload'));
console.log('Profile grouped fields, explicit identity reuse, private questionnaire storage, preference modes and QuickFill polish contracts passed.');

assert.ok(!profile.includes('My GPA is weighted')&&!profile.includes('My GPA is unweighted')&&!profile.includes('Use weighted GPA')&&!profile.includes('Use unweighted GPA'));
assert.ok(read('app/discover/page.tsx').includes('/fit-profile?edit=1')&&read('app/colleges/[id]/page.tsx').includes('/fit-profile?edit=1'));

assert.ok(profile.includes('full_name: name.trim()')&&profile.includes('profileDisplayName(firstName,lastName')&&profile.includes('originalName.current')&&profile.includes('setDetails(nextDetails)'));

const academic=profile.slice(profile.indexOf('<section id="academic-information"'),profile.indexOf('<section id="athletic-information"'));
assert.ok(academic.includes('>GPA</b>')&&!academic.includes('>Profile GPA *</b>'));
const gpaField=academic.indexOf('>GPA</b>'),majorField=academic.indexOf('Academic interests / possible majors'),testFields=academic.indexOf('keys={["act_score","sat_score"]}');
assert.ok(gpaField>=0&&gpaField<majorField&&majorField<testFields,'GPA, academic interests and tests must appear in that order');
assert.doesNotMatch(academic,/weighted_gpa|unweighted_gpa|Leave blank|Optional questionnaire GPA|Your GPA is used/);
assert.ok(profile.includes('delete extra.weighted_gpa;delete extra.unweighted_gpa'),'Retired GPA values must not be overwritten by profile saves');
assert.ok(detailFields.includes('keys.includes(f.key)'));

assert.ok(profile.includes('gpa: gpa.trim() ? Number(gpa) : null')&&profile.includes('if(gpa.trim()&&'));
assert.ok(profile.includes('!homeZip.trim() || !positions.length || !timezone')&&!profile.includes('>Phone number *</b>'));
console.log('Reduced Athlete onboarding fields preserve unknown GPA and required essentials.');
