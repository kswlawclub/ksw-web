import assert from "node:assert/strict";

// Synthetic Council only. Both partitions are approved but the second final is still unbound.
export function councilRows(l, groups, participants, matches) {
  const snapshot = participants.map((p, i) => ({
    type: "group_rank", groupId: p.group_id, teamId: p.team_id, rank: Math.floor(i / 2) + 1,
  }));
  const partitions = [], nodes = [];
  for (const [i, partition_key] of ["division_1","division_2"].entries()) {
    const entries = snapshot.filter(s=>s.rank % 2 === 1-i);
    const sides = entries.map(e=>e.teamId);
    const pair = (j, home, away, done) => {
      const id = partition_key + "-" + j, final = j === 3;
      const linked_match_id = final && i ? null : "m-" + id;
      nodes.push({
        competition_id:l.id, partition_key, id, round_index:final?1:0, round_label:final?"Final":"Semifinal",
        match_order:final?1:j, bracket_position:final?1:j, linked_match_id,
        home_source_type:final?"node_winner":"manual_team", away_source_type:final?"node_winner":"manual_team",
        home_source_node_id:final?partition_key+"-1":null, away_source_node_id:final?partition_key+"-2":null,
        home_source_team_id:final?null:home, away_source_team_id:final?null:away,
      });
      if (linked_match_id) matches.push({
        penalty_home_score:null, penalty_away_score:null, match_date:null, venue:null,
        id:linked_match_id, league_id:l.id, competition_stage:"knockout", knockout_partition_key:partition_key,
        home_team_id:home, away_team_id:away, home_score:done?2:null, away_score:done?1:null,
        winner_team_id:done?home:null, status:done?"finished":"scheduled",
      });
    };
    pair(1,sides[0],sides[1],true);
    pair(2,sides[2],sides[3],!i);
    pair(3,sides[0],sides[2],true);
    partitions.push({ competition_id:l.id, partition_key, approval_status:"approved",
      bracket_capacity:4, entrant_count:4, qualification_snapshot:entries,
      status:i?"active":"completed", champion_team_id:i?null:sides[0] });
  }
  return {
    competition_knockout_configs:[{ competition_id:l.id, template_key:"council_two_division", bracket_capacity:8,
      entrant_count:8, qualification_status:"approved", qualification_snapshot:snapshot, status:"fixtures_created" }],
    competition_knockout_partitions:partitions, competition_bracket_nodes:nodes,
    competition_groups:groups.map(g=>({...g, qualifiers_count:4})),
  };
}

export function completedRows(l, participants, matches) {
  const qualification_snapshot = participants.map((p,i)=>({
    type:"group_rank", groupId:p.group_id, teamId:p.team_id, rank:Math.floor(i/2)+1,
  }));
  const [a,b,c,d]=participants.map(p=>p.team_id);
  const nodes = [[a,d],[b,c],[a,b]].map(([home,away],i)=>{
    const linked_match_id = "main-m"+i;
    matches.push({
      league_id:l.id, id:linked_match_id, home_team_id:home, away_team_id:away,
      home_score:2, away_score:0, winner_team_id:home, status:"finished", competition_stage:"knockout",
    });
    return {
      competition_id:l.id, id:"main-n"+i, linked_match_id, partition_key:"main",
      round_index:i===2?1:0, round_label:i===2?"Final":"Semifinal", match_order:i===2?1:i+1,
      bracket_position:i===2?1:i+1,
      home_source_type:i===2?"node_winner":"manual_team",away_source_type:i===2?"node_winner":"manual_team",
      home_source_node_id:i===2?"main-n0":null,away_source_node_id:i===2?"main-n1":null,
      home_source_team_id:i===2?null:home,away_source_team_id:i===2?null:away,
    };
  });
  return {
    competition_knockout_configs:[{competition_id:l.id,template_key:"ksw_standard",bracket_capacity:4,
      entrant_count:4,qualification_status:"approved",qualification_snapshot,status:"completed"}],
    competition_bracket_nodes:nodes,
  };
}

export async function review({p, visit, capture, size, fit, cup, leagues, register}) {
  const at = (id) => "/admin/competitions/"+id;
  const menu = p.locator(".cw-picker select");
  const pick = async key => {
    if (await menu.isVisible()) await menu.selectOption(key);
    else {
      const b = p.locator('[data-panel="'+key+'"]');
      await b.focus();
      await p.keyboard.press("Enter");
    }
    await p.waitForFunction(k=>document.querySelector(".cw-picker select")?.value === k,key);
  };
  const layouts = async (view, shots = []) => {
    for (const w of [320,375,390,1280,1440]) {
      await size(w);
      await p.evaluate(()=>window.scrollTo(0,0));
      await fit();
      if (w >= 1280) {
        const boxes = await p.locator(".cw-nav button").evaluateAll(els=>els.map(e=>e.offsetHeight));
        assert.equal(new Set(boxes).size,1);
        assert.equal(boxes.length,6);
      }
      if (shots.includes(w)) await capture(view+"-"+w);
    }
  };
  await visit(at(cup.id),"th");
  await p.locator(".cc-fixtures").waitFor();
  assert.deepEqual(await p.locator(".cw-stats:visible strong").allTextContents(),["80","64","1"]);
  const signature = JSON.stringify(cup.current);
  await pick("teams");
  const list = p.locator(".cw-teams li");
  assert.equal(await list.count(),36);
  assert(!(await p.locator(".cc-fixtures").isVisible()));
  await layouts("teams",[390,1440]);
  await p.locator(".cw-search input[type=search]").fill("team a");
  assert.equal(await list.count(),5);
  await p.locator(".cw-search select").last().selectOption("name");
  await p.locator(".cw-search input[type=checkbox]").check();
  assert.equal(await list.count(),0);
  await p.locator("#cup-teams .cc-total button").click();
  await pick("group-stage");
  const g = p.locator(".cw-switch:visible");
  await g.getByText("E",{exact:true}).tap();
  assert.equal(await p.locator("table:visible tbody tr").count(),4);
  assert.equal(await p.locator(".cw-confirmed").count(),0);
  await layouts("group",[375,1440]);
  await pick("qualification");
  assert.equal(await g.locator("[aria-pressed=true]").innerText(),"E");
  await pick("knockout");
  await g.getByText("ชิงอันดับ 3",{exact:true}).click();
  assert.equal(await p.locator(".cc-fixtures li:visible").count(),1);
  assert(await p.locator("button[data-ref='107']").isDisabled());
  await layouts("bronze",[390]);
  await p.reload();
  await p.locator("button[data-ref='107']").waitFor();
  await p.waitForFunction(()=>document.querySelector(".cw-picker select")?.value==="knockout");
  assert.equal(await p.locator(".cc-fixtures li:visible").count(),1);
  await pick("program");
  assert.equal(await p.locator(".cc-fixtures li:visible").count(),80);
  assert.equal(JSON.stringify(cup.current),signature);
  const score = p.locator(".cc-fixtures [data-ref='1']");
  await score.click();
  await p.locator(".cc-fixtures input").first().fill("4");
  await pick("champion");
  await pick("program");
  assert.equal(await p.locator(".cc-fixtures input").first().inputValue(),"4");
  p.once("dialog",d=>d.accept());
  await score.click();
  await visit(at(leagues[1].id),"th");
  await p.locator("#cup-teams").waitFor();
  assert.equal(await list.count(),0);
  await pick("group-stage");
  await layouts("empty");
  const standard = register.find(l=>l.id===leagues[5].id);
  standard.progress.finished = 0;
  await visit(at(standard.id)+"#cup-group-stage","th",at(standard.id));
  await p.locator("#cup-group-stage").waitFor();
  assert.equal(await p.locator(".cw-rank:visible").count(),0);
  assert.doesNotMatch(await p.locator("#groups-summary").innerText(),/ผ่านเข้ารอบ/);
  await g.getByText("B",{exact:true}).click();
  await pick("program");
  assert.equal(await p.locator("form[id^=group-match]:visible").count(),1);
  const input = p.locator("form[id^=group-match]:visible input").first();
  await input.fill("7");
  await g.getByText("A",{exact:true}).click();
  await g.getByText("B",{exact:true}).click();
  assert.equal(await input.inputValue(),"7");
  await layouts("standard",[375]);
  standard.progress.finished = 1;
  await p.evaluate(()=>{ location.hash="groups-summary"; });
  await p.reload();
  await p.locator(".cw-candidate:visible").first().waitFor();
  assert.equal(await p.locator(".cw-confirmed").count(),0);
  await pick("qualification");
  await layouts("provisional");
  standard.progress = {finished:5,total:5};
  standard.season_status="completed";
  await visit(at(standard.id)+"?case=completed#cup-champion","th",at(standard.id));
  const result = p.locator("#cup-champion");
  await result.waitFor();
  assert.match(await result.innerText(),/Team[\s\S]*รองชนะเลิศ/);
  assert.doesNotMatch(await result.innerText(),/อันดับ 3/);
  await pick("knockout");
  assert.equal(await p.locator("[id^=knockout-match]:visible").count(),1);
  await p.locator(".cw-switch:visible button").first().click();
  assert.equal(await p.locator("[id^=knockout-match]:visible").count(),2);
  await layouts("completed");
  await visit(at(leagues[4].id)+"#cup-knockout-d2","th",at(leagues[4].id));
  await p.locator("#cup-knockout-d2 [id^=knockout-match]").first().waitFor();
  assert(!(await p.locator("#cup-knockout-d1").isVisible()));
  await p.locator("#cup-knockout-d2 .cw-switch button").last().click();
  await p.locator("#cup-knockout-d2 .cw-sources").waitFor();
  assert.equal(await p.locator("[id^=knockout-match]:visible").count(),0);
  await p.getByRole("button",{name:"Division 1",exact:true}).click();
  await p.locator("#cup-knockout-d1 [id^=knockout-match]").first().waitFor();
  assert.doesNotMatch(await p.locator("#cup-knockout-d1").innerText(), /undefined|NaN/);
  await layouts("council",[390,1440]);
  await pick("champion");
  await p.locator("#cup-champion").waitFor();
  await p.locator("#cup-champion").getByText(/Team/).first().waitFor();
  assert.match(await p.locator("#cup-champion").innerText(),/แชมป์ดิวิชั่น 1[\s\S]*แชมป์ดิวิชั่น 2[\s\S]*D2 รอผล/);
  await pick("group-stage");
  await p.locator(".cw-confirmed:visible").first().waitFor();
  await visit(at(leagues[0].id),"th");
  assert.equal(await p.locator(".cw-nav").count(),0);
  console.log("Cup-only synthetic workspace, keyboard/touch, visibility, selection, drafts and Council partitions PASS");
}
