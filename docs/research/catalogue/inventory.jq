def valid: type == "object" and (.datasetId | type == "string" and length > 0);
def success: .code == 0 and (.data|type=="object") and (.data.datasets|type=="array");
[.[] | select(success) | .data.datasets[] | select(valid)] as $all |
($all | unique_by(.datasetId)) as $records |
(.[0].data | objects // {}) as $first |
[to_entries[] | (.key+1) as $page | .value |
 if success|not then {page:$page,http,code}
 elif any(.data.datasets[]; valid|not) then {page:$page,error:"missing ID"}
 elif .data.pages != $first.pages or .data.totalRowCount != $first.totalRowCount
 then {page:$page,error:"catalogue size changed"} else empty end] as $failures |
{
 complete: (length == $first.pages and ($records|length) == $first.totalRowCount
            and ($failures|length)==0 and ($records|length)==($all|length)),
 expectedPages:$first.pages, attempted:length, expected:$first.totalRowCount,
 duplicates: (($all|length)-($records|length)), failures:$failures,
 records: [$records[] | {datasetId,name,format,managedByAgencyName,lastUpdatedAt,status,isDeprecated}]
}
